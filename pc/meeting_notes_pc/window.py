import ctypes
import threading
import tkinter as tk
from collections.abc import Callable
from tkinter import messagebox, simpledialog

from .certificates import main_address
from .engine import CLAUDE, ENGINES
from .gemma_server import find_gemma
from .notes import check_key
from .service import Service

BACKGROUND, PANEL, RED, TEXT, MUTED = "#0a0a0b", "#161618", "#ff3b30", "#f5f5f5", "#a8a8ae"
REFRESH_MS = 1000
VIETNAMESE_LANGUAGE_ID = 0x2A

STRINGS = {
    "en": {
        "ready": "READY", "busy": "TRANSCRIBING ({count})", "code": "Pairing code", "pair": "Pair a phone", "closes": "Pairing code, closes in {seconds} s",
        "newDevice": "A new phone was paired. If it was not yours, press Remove all devices.",
        "address": "PC address",
        "offline": "No network", "devices": "Paired devices: {count}", "forget": "Remove all devices",
        "confirm": "Paired devices will have to pair again. Remove them?",
        "hint": "Keep this window open while transcribing or writing notes.\nAudio is deleted as soon as the transcript is ready.",
        "writing": "WRITING NOTES ({count})", "addKey": "Add a Claude API key", "removeKey": "Remove the Claude API key",
        "engine": "AI notes written by", "gemma": "Gemma on this PC (free, text stays here)", "claude": "Claude (paid, text is sent to Anthropic)",
        "noGemma": "Gemma 4 E4B was not found. Download it in LM Studio.",
        "keyPrompt": "Paste a Claude API key.\nCreate one at platform.claude.com, under API keys.\n\nIt is encrypted and stays on this PC.\nWhen you ask for notes, the transcript text is sent to Anthropic.",
        "keyRemove": "Remove the saved Claude API key from this PC?", "keyChecking": "Checking the key...", "keySaved": "Claude is ready to write notes.",
        "keyErrors": {
            "BAD_KEY": "Claude did not accept this key. Check that you copied all of it.",
            "OFFLINE": "Could not reach Claude. Check the internet connection, then try again.",
            "OTHER": "Could not check the key. Try again in a moment.",
        },
    },
    "vi": {
        "ready": "SẴN SÀNG", "busy": "ĐANG TRANSCRIPT ({count})", "code": "Mã ghép nối", "pair": "Ghép điện thoại", "closes": "Mã ghép nối, đóng sau {seconds} giây",
        "newDevice": "Vừa có điện thoại mới ghép nối. Nếu không phải máy của bạn, bấm Gỡ mọi thiết bị.",
        "address": "Địa chỉ PC",
        "offline": "Không có mạng", "devices": "Thiết bị đã ghép: {count}", "forget": "Gỡ mọi thiết bị",
        "confirm": "Các thiết bị đã ghép sẽ phải ghép lại. Gỡ hết?",
        "hint": "Giữ cửa sổ này mở khi đang transcript hoặc viết ghi chú.\nAudio bị xóa ngay khi có transcript.",
        "writing": "ĐANG VIẾT GHI CHÚ ({count})", "addKey": "Thêm Claude API key", "removeKey": "Xóa Claude API key",
        "engine": "Ghi chú AI do ai viết", "gemma": "Gemma trên PC này (miễn phí, văn bản ở lại đây)", "claude": "Claude (trả phí, văn bản gửi tới Anthropic)",
        "noGemma": "Không tìm thấy Gemma 4 E4B. Hãy tải nó trong LM Studio.",
        "keyPrompt": "Dán Claude API key vào đây.\nTạo key ở platform.claude.com, mục API keys.\n\nKey được mã hóa và chỉ nằm trên PC này.\nKhi bạn tạo ghi chú, văn bản transcript được gửi tới Anthropic.",
        "keyRemove": "Xóa Claude API key đã lưu khỏi PC này?", "keyChecking": "Đang kiểm tra key...", "keySaved": "Claude đã sẵn sàng viết ghi chú.",
        "keyErrors": {
            "BAD_KEY": "Claude không nhận key này. Kiểm tra xem bạn đã copy đủ chưa.",
            "OFFLINE": "Không kết nối được Claude. Kiểm tra mạng rồi thử lại.",
            "OTHER": "Chưa kiểm tra được key. Thử lại sau ít phút.",
        },
    },
}


def system_language() -> str:
    return "vi" if ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3FF == VIETNAMESE_LANGUAGE_ID else "en"


class Window:
    def __init__(self, service: Service, language: str):
        self._service = service
        self._strings = STRINGS[language]
        self.root = tk.Tk()
        self.root.title("Meeting Notes PC")
        self.root.configure(bg=BACKGROUND, padx=28, pady=22)
        self.root.resizable(False, False)
        self._label("MEETING NOTES PC", 20, TEXT, True).pack()
        self.status = self._label("", 12, RED, True)
        self.status.pack(pady=(2, 14))
        panel = tk.Frame(self.root, bg=PANEL, padx=26, pady=16, highlightthickness=1, highlightbackground=RED)
        panel.pack(fill="x")
        self.code_title = self._label("", 10, MUTED, parent=panel)
        self.code_title.pack()
        self.code = self._label("", 32, RED, True, parent=panel)
        self.code.pack()
        self._label(self._strings["address"], 10, MUTED, parent=panel).pack(pady=(10, 0))
        self.address = self._label("", 15, TEXT, True, parent=panel)
        self.address.pack()
        self._button(self._strings["pair"], service.pairing.open).pack(pady=(14, 0))
        self._known_devices = service.pairing.device_count
        self.devices = self._label("", 10, MUTED)
        self.devices.pack(pady=(14, 4))
        self._button(self._strings["forget"], self._forget).pack()
        self._label(self._strings["engine"], 10, MUTED).pack(pady=(16, 2))
        self.engine = tk.StringVar(value=service.engine.load())
        for engine in ENGINES:
            self._choice(self._strings[engine], engine).pack(anchor="w")
        self.engine_hint = self._label(self._strings["noGemma"], 9, RED)
        self.key = self._button("", self._change_key)
        self.hint = self._label(self._strings["hint"], 9, MUTED)
        self.hint.pack(pady=(14, 0))
        self._show_engine_state()
        self.refresh()

    def _label(self, text: str, size: int, color: str, bold: bool = False, parent: tk.Misc | None = None) -> tk.Label:
        owner = parent or self.root
        return tk.Label(owner, text=text, bg=owner.cget("bg"), fg=color, font=("Segoe UI", size, "bold" if bold else "normal"))

    def _button(self, text: str, command: Callable[[], None]) -> tk.Button:
        return tk.Button(
            self.root, text=text, command=command, bg=PANEL, fg=TEXT,
            activebackground=RED, activeforeground=TEXT, relief="flat", padx=12, pady=4,
        )

    def _choice(self, text: str, engine: str) -> tk.Radiobutton:
        return tk.Radiobutton(
            self.root, text=text, variable=self.engine, value=engine, command=self._choose_engine, font=("Segoe UI", 10),
            bg=BACKGROUND, fg=TEXT, selectcolor=PANEL, activebackground=BACKGROUND, activeforeground=RED, highlightthickness=0,
        )

    def _choose_engine(self) -> None:
        self._service.engine.save(self.engine.get())
        self._show_engine_state()
        if self.engine.get() == CLAUDE and self._service.api_key.load() is None:
            self._change_key()

    def _show_engine_state(self) -> None:
        self.key.pack_forget()
        self.engine_hint.pack_forget()
        if self.engine.get() == CLAUDE:
            self.key.pack(pady=(8, 0), before=self.hint)
        elif find_gemma() is None:
            self.engine_hint.pack(pady=(4, 0), before=self.hint)
        has_key = self._service.api_key.load() is not None
        self.key.config(text=self._strings["removeKey" if has_key else "addKey"], state="normal")

    def _change_key(self) -> None:
        store = self._service.api_key
        if store.load() is not None:
            if messagebox.askyesno("Meeting Notes PC", self._strings["keyRemove"]):
                store.clear()
                self._show_engine_state()
            return
        entered = simpledialog.askstring("Meeting Notes PC", self._strings["keyPrompt"], show="*", parent=self.root)
        key = "".join((entered or "").split())
        if not key:
            return
        self.key.config(text=self._strings["keyChecking"], state="disabled")
        outcome: list[str | None] = []
        checker = threading.Thread(target=lambda: outcome.append(check_key(key)), daemon=True)
        checker.start()
        self._finish_key(key, checker, outcome)

    def _finish_key(self, key: str, checker: threading.Thread, outcome: list[str | None]) -> None:
        if checker.is_alive():
            self.root.after(200, self._finish_key, key, checker, outcome)
            return
        error = outcome[0] if outcome else "OTHER"
        if error is None:
            self._service.api_key.save(key)
        self._show_engine_state()
        if error is None:
            messagebox.showinfo("Meeting Notes PC", self._strings["keySaved"])
        else:
            errors = self._strings["keyErrors"]
            messagebox.showerror("Meeting Notes PC", errors.get(error, errors["OTHER"]))

    def _forget(self) -> None:
        if messagebox.askyesno("Meeting Notes PC", self._strings["confirm"]):
            self._service.pairing.forget_all()

    def refresh(self) -> None:
        count = self._service.jobs.active_count()
        writing = self._service.notes.active_count()
        pairing = self._service.pairing
        code, seconds, devices = pairing.code, pairing.seconds_left, pairing.device_count
        states = [self._strings[key].format(count=number) for key, number in (("busy", count), ("writing", writing)) if number]
        self.status.config(text=" · ".join(states) or self._strings["ready"])
        self.code_title.config(text=self._strings["closes"].format(seconds=seconds) if seconds else self._strings["code"])
        self.code.config(text=f"{code[:4]} {code[4:]}" if seconds else "•••• ••••")
        self.address.config(text=main_address() or self._strings["offline"])
        self.devices.config(text=self._strings["devices"].format(count=devices))
        self.root.after(REFRESH_MS, self.refresh)
        has_new_device, self._known_devices = devices > self._known_devices, devices
        if has_new_device:
            messagebox.showwarning("Meeting Notes PC", self._strings["newDevice"])
