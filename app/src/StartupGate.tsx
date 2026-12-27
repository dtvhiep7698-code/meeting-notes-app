import { Component, type ReactNode, useCallback, useEffect, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { LoadingScreen } from "./ui/LoadingScreen.tsx";
import { colors } from "./ui/theme.ts";

const minimumLoadingMs = 2000;
const maxRetries = 10;
const retryDelayMs = 300;

type RetryProps = { children: ReactNode; onError: () => void; onGiveUp: (message: string) => void };
type RetryState = { hasError: boolean; attempt: number };

class RetryBoundary extends Component<RetryProps, RetryState> {
  state: RetryState = { hasError: false, attempt: 0 };
  timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(): Partial<RetryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError();
    if (this.state.attempt >= maxRetries) {
      this.props.onGiveUp(error.message);
      return;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => this.setState((current) => ({ hasError: false, attempt: current.attempt + 1 })),
      retryDelayMs,
    );
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

export function StartupGate({ children }: { children: ReactNode }) {
  const [isActive, setIsActive] = useState(AppState.currentState === "active");
  const [isMinimumOver, setIsMinimumOver] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const markLoaded = useCallback(() => setIsLoaded(true), []);
  const markFailed = useCallback(() => setIsLoaded(false), []);

  useEffect(() => {
    const timer = setTimeout(() => setIsMinimumOver(true), minimumLoadingMs);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isActive) return;
    if (AppState.currentState === "active") {
      setIsActive(true);
      return;
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setIsActive(true);
    });
    return () => subscription.remove();
  }, [isActive]);

  const isOpen = isLoaded && isMinimumOver;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {isActive && (
        <View
          style={styles.screen}
          importantForAccessibility={isOpen ? "auto" : "no-hide-descendants"}
          pointerEvents={isOpen ? "auto" : "none"}
        >
          <RetryBoundary onError={markFailed} onGiveUp={setErrorMessage}>
            {children}
            <ReadySignal onReady={markLoaded} />
          </RetryBoundary>
        </View>
      )}
      {!isOpen && <LoadingScreen errorMessage={errorMessage} />}
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.background } });
