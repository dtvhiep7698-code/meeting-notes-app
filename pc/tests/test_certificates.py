import socket
import unittest
from unittest import mock

from meeting_notes_pc.certificates import local_addresses


class CertificateTest(unittest.TestCase):
    def test_lists_only_addresses_the_authority_may_sign(self):
        entries = [(None, None, None, "", (address, 0)) for address in ("10.0.0.42", "169.254.39.160", "8.8.8.8", "172.18.240.1")]
        with mock.patch.object(socket, "getaddrinfo", return_value=entries):
            self.assertEqual(local_addresses(), ["10.0.0.42", "127.0.0.1", "172.18.240.1"])
