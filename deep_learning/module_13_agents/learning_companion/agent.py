"""Planning-then-execution learning agent, with explicit operational plans."""
from .tools import CalculatorTool, DocumentTool, ToolError
from .memory import Memory
from .assessment import Assessment
from pathlib import Path

class Agent:
    def __init__(self, corpus, database, exercises=None):
        self.documents = DocumentTool(corpus)
        self.calculator = CalculatorTool()
        self.memory = Memory(database)
        try:
            self.assessment = Assessment(self.memory, exercises or Path(__file__).resolve().parents[1] / 'data/exercises.json')
        except Exception:
            self.memory.close()
            raise

    def profile(self):
        return {**self.memory.profile(), 'assessment': self.assessment.profile(),
                'learning_path': self.assessment.path()}

    def practice(self, topic=None):
        if topic is None:
            topic = self.assessment.path()['recommendation']['topic']
            if topic is None:
                return {'status': 'practice_complete', 'learning_path': self.assessment.path()}
        return self.assessment.issue(topic)

    def answer(self, attempt_id, response):
        return self.assessment.submit(attempt_id, response)

    def ask(self, request, explore=True):
        if not isinstance(request, str) or not 1 <= len(request.strip()) <= 600 or any(ord(c)<32 and c not in '\n\t' for c in request):
            return {'status':'invalid', 'answer':'Enter 1-600 printable characters.', 'plan':[]}
        request = request.strip()
        # Plain-language explanation can optionally request arithmetic using an explicit delimiter.
        parts = request.split('| calc:', 1)
        calc_only = request.lower().startswith('calc:')
        query = '' if calc_only else parts[0].strip()
        expression = request[5:].strip() if calc_only else (parts[1].strip() if len(parts)>1 else None)
        plan = []
        if query:
            plan.append('Retrieve matching local learning notes and their source.')
        if expression is not None:
            plan.append('Validate and calculate the explicit arithmetic expression.')
        plan.append('Check tool results, compose bounded output, and save the episode.')
        evidence, failures, calculations = [], [], []
        if query:
            try:
                evidence = self.documents.search(query)
            except ToolError as exc:
                failures.append(str(exc))
        if expression is not None:
            try:
                calculations.append({'expression':expression, 'value':self.calculator.calculate(expression)})
            except ToolError as exc:
                failures.append(str(exc))
        action, context = 'none', 'unknown'
        answer, policy_reason = [], None
        if evidence:
            doc = evidence[0]
            context = doc['id']
            action, policy_reason = self.memory.choose(context, explore)
            answer.append(doc['text'])
            if action == 'worked_example':
                answer.append('Worked example: ' + doc['example'])
            if action == 'quiz':
                answer.append('Self-check: ' + doc['quiz'] + '\nAnswer after trying: ' + doc['answer'])
            answer.append('Source: ' + doc['source'])
        elif query:
            answer.append('No supported local explanation found. Try overfitting, data splits, gradient descent, learning rate, or bandits.')
        for calc in calculations:
            answer.append(f"Calculation: {calc['expression']} = {calc['value']}")
        if failures:
            answer.append('Tool issue: ' + ' '.join(failures))
        supported = bool(evidence or calculations)
        status = 'partial' if supported and (failures or (query and not evidence)) else ('ok' if supported else 'fallback')
        result = {'status':status, 'plan':plan, 'action':action, 'context':context,
                  'policy_reason':policy_reason, 'answer':'\n\n'.join(answer),
                  'sources':[{'id':d['id'], 'url':d['source'], 'score':d['score']} for d in evidence[:1]],
                  'calculations':calculations, 'errors':failures,
                  'limitations':'Local lexical retrieval and templates; no language model or web browsing. Feedback measures usefulness, not mastery.'}
        result['episode_id'] = self.memory.record(context, action, request, result)
        return result
