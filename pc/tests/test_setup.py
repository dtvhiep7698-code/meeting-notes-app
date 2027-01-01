import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

PC = Path(__file__).parents[1]
MINIMUM = json.loads((PC / "minimum-specs.json").read_text("utf-8"))
ENOUGH = {**MINIMUM, "architecture": 9, "graphics": "NVIDIA"}
ARM64 = 12


def powershell(*arguments, **options):
    return subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", *arguments], capture_output=True, text=True, timeout=60, **options)


class SetupTest(unittest.TestCase):
    def problems(self, *cases):
        script = f"""
            $ErrorActionPreference = 'Stop'
            . '{PC / "check-pc.ps1"}'
            $minimum = ConvertFrom-Json $env:MINIMUM
            foreach ($specs in (ConvertFrom-Json $env:CASES)) {{ ConvertTo-Json -Compress @(Get-PcProblems $specs $minimum) }}
        """
        result = powershell("-Command", script, env={**os.environ, "MINIMUM": json.dumps(MINIMUM), "CASES": json.dumps(cases)})
        self.assertEqual(result.returncode, 0, result.stderr)
        return [json.loads(line) for line in result.stdout.splitlines()]

    def test_only_a_pc_that_meets_every_limit_passes(self):
        exact, no_card, *short = self.problems(
            ENOUGH,
            {**ENOUGH, "graphics": None},
            {**ENOUGH, "memoryGB": 8},
            {**ENOUGH, "freeDiskGB": 9.9},
            {**ENOUGH, "windowsBuild": 17763},
            {**ENOUGH, "architecture": ARM64},
        )
        self.assertEqual((exact, no_card), ([], []))
        self.assertEqual(short[0], ["Memory: at least 16 GB is needed. This PC has 8 GB."])
        for found, name in zip(short, ("Memory", "Free disk space", "Windows", "Processor"), strict=True):
            self.assertEqual(len(found), 1)
            self.assertTrue(found[0].startswith(name))

    def test_specs_that_cannot_be_read_do_not_pass(self):
        [found] = self.problems(dict.fromkeys(ENOUGH))
        self.assertEqual(len(found), 4)
        self.assertTrue(all("could not be read" in problem for problem in found))

    def test_setup_stops_before_it_creates_or_downloads_anything(self):
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder)
            scripts = home / "pc"
            scripts.mkdir()
            for name in ("setup.ps1", "check-pc.ps1"):
                shutil.copy(PC / name, scripts)
            (scripts / "minimum-specs.json").write_text(json.dumps({**MINIMUM, "freeDiskGB": 10**6}), "utf-8")
            system = Path(os.environ["SystemRoot"]) / "System32"
            isolated = {"USERPROFILE": folder, "HOMEDRIVE": home.drive, "HOMEPATH": folder[len(home.drive):], "PATH": f"{system};{system / 'WindowsPowerShell/v1.0'}"}
            result = powershell("-File", str(scripts / "setup.ps1"), env={**os.environ, **isolated})
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn("Nothing was downloaded", result.stdout)
            self.assertIn("Free disk space: at least 1000000 GB is needed", result.stdout)
            self.assertFalse((home / ".meeting-notes-pc").exists())
            self.assertFalse((home / "app").exists())


if __name__ == "__main__":
    unittest.main()
