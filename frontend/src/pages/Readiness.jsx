import { useState } from 'react';
import { api, Form, Link, Problem, useApi } from '../lib.jsx';

const advice = {
  'Ready': 'You already practise most of these. A mentor can help you pick a harder challenge.',
  'Getting there': 'Some of these come easily and some don\'t. Choose the one you rated lowest and work on that first.',
  'Just starting': 'You answered honestly, which is the hard part. Pick one trait and take a small step this week.',
};

export function Readiness() {
  const { data: questions, error } = useApi('/readiness');
  const [result, setResult] = useState();
  return (
    <div className="wrap page narrow">
      <h1>Self-check</h1>
      {error && <Problem error={error} />}
      {result ? (
        <div role="status">
          <p className="lead"><strong>{result.level}.</strong> {advice[result.level]}</p>
          <p>This is a starting point for a conversation, not a grade.</p>
          <div className="actions"><Link className="button" to="/courses">See courses</Link><button className="linkish" onClick={() => setResult()}>Take it again</button></div>
        </div>
      ) : questions && (
        <>
          <p className="lead">Rate each line from 1 (not me yet) to 5 (very much me). We don't save your answers.</p>
          <Form button="See where I am" onSubmit={async (f) => {
            setResult(await api('/readiness', { answers: questions.map((_, i) => Number(f[`q${i}`])) }));
          }}>
            {questions.map((q, i) => (
              <fieldset key={q} className="rating">
                <legend>{q}</legend>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n}><input type="radio" name={`q${i}`} value={n} required /><span>{n}</span></label>
                ))}
              </fieldset>
            ))}
          </Form>
        </>
      )}
    </div>
  );
}
