Set shell = CreateObject("WScript.Shell")
Set files = CreateObject("Scripting.FileSystemObject")
python = shell.ExpandEnvironmentStrings("%USERPROFILE%") & "\.meeting-notes-pc\venv\Scripts\pythonw.exe"
If files.FileExists(python) Then
  shell.CurrentDirectory = files.GetParentFolderName(WScript.ScriptFullName)
  shell.Run """" & python & """ -m meeting_notes_pc", 1, False
Else
  MsgBox "Run setup.ps1 first.", 48, "Meeting Notes PC"
End If
