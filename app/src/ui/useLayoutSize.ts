import { useCallback, useState } from "react";
import type { LayoutChangeEvent } from "react-native";

export function useLayoutSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
  }, []);
  return { ...size, isMeasured: size.width > 0 && size.height > 0, onLayout };
}
