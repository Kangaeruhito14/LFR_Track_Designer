/** Asks before something that cannot be undone. */
import { create } from 'zustand';
import { Button } from './controls';
import { Dialog } from './Dialog';

interface Question {
  readonly title: string;
  readonly text: string;
  readonly yes: string;
  readonly danger?: boolean;
}

const useQuestion = create<{ question: Question | null; answer: (yes: boolean) => void }>(() => ({ question: null, answer: () => {} }));

export function ask(question: Question): Promise<boolean> {
  useQuestion.getState().answer(false);
  return new Promise((resolve) => {
    useQuestion.setState({ question, answer: (yes) => { useQuestion.setState({ question: null, answer: () => {} }); resolve(yes); } });
  });
}

export function Confirm() {
  const { question, answer } = useQuestion();
  if (!question) return null;
  return (
    <Dialog
      title={question.title} size="small" onClose={() => answer(false)}
      footer={<><Button onClick={() => answer(false)}>Cancel</Button><Button tone={question.danger ? 'danger' : 'primary'} onClick={() => answer(true)} data-first>{question.yes}</Button></>}
    >
      <p className="dialog-text">{question.text}</p>
    </Dialog>
  );
}
