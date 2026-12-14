"""Check descriptors and memory boundaries in the linked RAM trial."""
from pathlib import Path
import re
import unittest

build = Path(__file__).resolve().parents[1] / 'sdk-midi/build-ram/audio'
symbols = (build / 'probe.map').read_text()
image = (build / 'probe.bin').read_bytes()


class AudioTrial(unittest.TestCase):
    def test_config(self):
        entry = re.search(r'^\s*\w+\s+(\w+)\s+(\w+)\s+\d+\s+cfg_desc$', symbols, re.M)
        start = int(entry[1], 16) - 0x101600
        data = image[start:start + int(entry[2], 16)]
        self.assertEqual(data[:5], bytes([9, 2, len(data), 0, 3]))
        records = []
        while data:
            self.assertTrue(2 <= data[0] <= len(data))
            records.append(data[:data[0]])
            data = data[data[0]:]
        self.assertEqual([(d[2], d[3], d[4]) for d in records if d[1] == 4],
                         [(0,0,0), (1,0,2), (2,0,0), (2,1,1)])
        self.assertEqual([(d[2], d[3], d[4]) for d in records if d[1] == 5],
                         [(1,2,64), (129,2,64), (131,13,64)])
        self.assertEqual(int.from_bytes(records[-3][-3:], 'little'), 32000)

    def test_ram(self):
        self.assertLessEqual(len(image), 0x5000)
        self.assertNotIn('spi_byte', symbols)
        end = re.search(r'^\s*(\w+)\s+.* _ebss = ', symbols, re.M)
        self.assertLessEqual(int(end[1], 16), 0x107600)


if __name__ == '__main__':
    unittest.main()
