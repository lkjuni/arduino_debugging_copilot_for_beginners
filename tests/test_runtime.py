import sys
from pathlib import Path
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import firmware
import server

class WaveformTests(unittest.TestCase):
    def test_vcd_samples(self):
        vcd = """$timescale
  1 ns
$end
$var wire 1 ! D0 $end
$var wire 1 " D1 $end
$enddefinitions $end
#0
1!
0"
#250000000
0!
1"
#505000000
0"
"""
        self.assertEqual(firmware.read_vcd(vcd,[2,5],[120,420]),[{2:1,5:0},{2:0,5:1}])
    def test_reject_missing_signals(self):
        with self.assertRaises(firmware.LabError):
            firmware.read_vcd('$timescale 1 ns $end\n$var wire 1 ! D0 $end\n0!', [2,5], [10])
    def test_reject_empty_project(self):
        with self.assertRaises(firmware.LabError):
            firmware.simulate({'diagram':{},'code':firmware.PROBE,'times':[30]})
    def test_reject_include(self):
        with self.assertRaises(firmware.LabError):
            firmware.compile_sketch('#include "other.h"',None)

class SettingsTests(unittest.TestCase):
    def test_endpoint(self):
        self.assertEqual(server.endpoint('https://example.org/v1/'),'https://example.org/v1/chat/completions')
        for url in ('http://example.org','https://foo:bar@example.org/v1','https://example.org/?key=abcdef'):
            with self.assertRaises(firmware.LabError):
                server.endpoint(url)
    def test_independent_mode_and_disconnect(self):
        svc=server.Services()
        with patch.object(server,'complete',return_value='OK') as model:
            out=svc.api('model',{'base':'https://example.org/v1','model':'unit-model','key':'TEST_KEY_PLACEHOLDER'})
            self.assertNotIn('TEST_KEY_PLACEHOLDER',str(out))
            with self.assertRaises(firmware.LabError):
                svc.api('chat',{'context':{},'independent':True})
            self.assertEqual(model.call_count,1)
            svc.api('disconnect',{'service':'model'})
            self.assertIsNone(svc.llm)
    def test_no_cloud_substitution(self):
        with self.assertRaises(firmware.LabError):
            server.Services().api('run',{'cloud':True,'code':firmware.PROBE,'times':[30]})

if __name__=='__main__':
    unittest.main()
