"""Regression coverage for malformed local data and feedback integrity."""
import json
import tempfile
import unittest
from pathlib import Path
from learning_companion.agent import Agent
from learning_companion.memory import Memory
from learning_companion.tools import DocumentTool, ToolError
ROOT = Path(__file__).resolve().parents[1]
class BoundaryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name)/'notes.json'
        self.doc = json.loads((ROOT/'data/notes.json').read_text())[0]
    def tearDown(self):
        self.tmp.cleanup()
    def write_search(self, docs):
        self.path.write_text(json.dumps(docs))
        return DocumentTool(self.path).search('overfitting')
    def test_non_object_collection_member(self):
        with self.assertRaises(ToolError): self.write_search([42])
    def test_duplicate_topic_ids_rejected(self):
        with self.assertRaises(ToolError): self.write_search([self.doc,self.doc])
    def test_blank_required_field_rejected(self):
        self.doc['text']=' '
        with self.assertRaises(ToolError): self.write_search([self.doc])
    def test_corpus_cannot_override_retrieval_score(self):
        self.doc['score']=999
        self.assertEqual(self.write_search([self.doc])[0]['score'],1.0)
    def test_feedback_id_must_be_integer(self):
        m=Memory(':memory:')
        try:
            for value in [True,0,-1,1.0,'1']:
                with self.subTest(value=value), self.assertRaises(ValueError): m.feedback(value,1)
        finally: m.close()
    def test_out_of_range_rewards_rejected(self):
        m=Memory(':memory:')
        try:
            ep=m.record('topic','concise','request',{})
            for value in [True,-0.01,1.01,float('inf'),'1']:
                with self.subTest(value=value), self.assertRaises(ValueError): m.feedback(ep,value)
            self.assertEqual(m.profile()['policy'],[])
        finally: m.close()
    def test_unrated_episodes_do_not_train(self):
        m=Memory(':memory:')
        try:
            for _ in range(10): m.record('topic',m.choose('topic')[0],'request',{})
            self.assertEqual(m.choose('topic')[0],'concise')
            self.assertEqual(m.profile()['policy'],[])
        finally: m.close()
    def test_malformed_document_preserves_calculation(self):
        self.path.write_text('[42]')
        a=Agent(self.path,':memory:')
        try:
            r=a.ask('overfitting | calc: 2+2')
            self.assertEqual(r['status'],'partial')
            self.assertEqual(r['calculations'][0]['value'],4)
            self.assertTrue(r['errors'])
        finally: a.memory.close()
