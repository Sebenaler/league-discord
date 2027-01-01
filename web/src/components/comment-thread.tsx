"use client";

import { startTransition, useOptimistic, useState, type SubmitEvent } from "react";
import { addCommentAction, deleteCommentAction } from "@/lib/actions";
import { cleanComment, MAX_COMMENT, type Comment } from "@/lib/comment-text";

type Shown = Comment & { saving?: boolean };
type Edit = { add: Shown } | { remove: number };

export function CommentThread({ gameId, comments }: { gameId: string; comments: Comment[] }) {
  // shown is the saved comments plus edits still on their way. When an action ends, React drops its edit
  // and shows the saved list again, so a failed one undoes itself.
  const [shown, edit] = useOptimistic<Shown[], Edit>(comments, (list, e) => (
    "add" in e ? [...list, e.add] : list.filter((c) => c.id !== e.remove)
  ));
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const run = (e: Edit, action: () => Promise<string | null>, undo?: () => void) => {
    setProblem(null);
    startTransition(async () => {
      edit(e);
      const wrong = await action().catch(() => "The website could not be reached. Please try again.");
      if (!wrong) return;
      startTransition(() => { setProblem(wrong); undo?.(); });
    });
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = cleanComment(text);
    if (!body) return setProblem("Write something first.");
    setText("");
    run(
      { add: { id: -Date.now(), author: "You", body, when: "Saving…", canDelete: false, saving: true } },
      () => addCommentAction(gameId, body),
      () => setText((now) => now || body), // give it back, unless they started another
    );
  };

  return (
    <>
      {shown.length === 0 && <p className="text-muted">No comments yet.</p>}
      <ul className="space-y-3">
        {shown.map((c) => (
          <li key={c.id} className={`rounded-lg border border-line bg-panel px-4 py-3 ${c.saving ? "opacity-60" : ""}`}>
            <div className="flex items-baseline justify-between gap-4 text-sm text-muted">
              <p className="min-w-0 wrap-anywhere"><span className="font-semibold text-foreground">{c.author}</span> · {c.when}</p>
              {c.canDelete && (
                <button
                  type="button"
                  className="cursor-pointer hover:text-loss"
                  onClick={() => { if (confirm(`Delete this comment by ${c.author}?`)) run({ remove: c.id }, () => deleteCommentAction(c.id)); }}
                >
                  Delete
                </button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-line wrap-anywhere">{c.body}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-6">
        <label htmlFor="comment" className="text-sm text-muted">Add a comment</label>
        <textarea
          id="comment"
          rows={3}
          required
          maxLength={MAX_COMMENT}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="mt-2 block w-full rounded-lg border border-line bg-panel px-4 py-3"
        />
        <div className="mt-3 flex items-center justify-between gap-4">
          <p role="alert" className="text-sm text-loss">{problem}</p>
          <span className="flex shrink-0 items-center gap-4">
            {text.length > MAX_COMMENT - 100 && <span className="text-sm text-muted">{MAX_COMMENT - text.length} left</span>}
            <button type="submit" className="cursor-pointer rounded-lg bg-gold px-5 py-2 font-semibold text-background hover:brightness-110">Post</button>
          </span>
        </div>
      </form>
    </>
  );
}
