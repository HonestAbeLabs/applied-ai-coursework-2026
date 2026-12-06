"""StudyPilot CLI. Student: Ibrahim Hasan. Team: Individual. Course: ITAI 2376."""
import argparse
import json
import sqlite3
from pathlib import Path
from .agent import Agent

def main():
    parser = argparse.ArgumentParser(description='StudyPilot | Ibrahim Hasan | Individual | ITAI 2376')
    parser.add_argument('--db', default='study_memory.sqlite3')
    parser.add_argument('--corpus', default=str(Path(__file__).resolve().parents[1] / 'data' / 'notes.json'))
    sub = parser.add_subparsers(dest='command', required=True)
    ask = sub.add_parser('ask'); ask.add_argument('request'); ask.add_argument('--greedy', action='store_true')
    rate = sub.add_parser('feedback'); rate.add_argument('episode_id',type=int); rate.add_argument('reward',type=float)
    practice = sub.add_parser('practice'); practice.add_argument('topic', nargs='?')
    answer = sub.add_parser('answer'); answer.add_argument('attempt_id',type=int); answer.add_argument('response')
    sub.add_parser('path')
    sub.add_parser('profile')
    sub.add_parser('interactive')
    args = parser.parse_args()
    agent = None
    try:
        agent = Agent(args.corpus, args.db)
        if args.command == 'ask':
            result = agent.ask(args.request, explore=not args.greedy)
        elif args.command == 'feedback':
            result = agent.memory.feedback(args.episode_id, args.reward)
        elif args.command == 'profile':
            result = agent.profile()
        elif args.command == 'practice':
            result = agent.practice(args.topic)
        elif args.command == 'answer':
            result = agent.answer(args.attempt_id, args.response)
        elif args.command == 'path':
            result = agent.assessment.path()
        else:
            print('StudyPilot | Ibrahim Hasan | Individual | ITAI 2376\nLocal notes + calculator. Type quit to leave. Do not enter private data.')
            while True:
                request = input('\nYou> ')
                if request.lower() in ('quit','exit'): break
                result = agent.ask(request)
                print(json.dumps(result, indent=2))
                if result.get('action') in ('concise','worked_example','quiz'):
                    rating = input('Usefulness reward 0..1 (Enter to skip)> ').strip()
                    if rating:
                        try: print(agent.memory.feedback(result['episode_id'], float(rating)))
                        except ValueError as exc: print('Feedback rejected:',exc)
            return 0
        print(json.dumps(result, indent=2))
        return 0
    except (ValueError, OSError, sqlite3.Error) as exc:
        print(json.dumps({'status':'error','message':str(exc)}))
        return 2
    except (EOFError, KeyboardInterrupt):
        return 0
    finally:
        if agent: agent.memory.close()

if __name__ == '__main__':
    raise SystemExit(main())
