import React, { useState } from 'react';
import { MessageSquarePlus, Star } from 'lucide-react';
import { authFetch } from '../lib/authClient';

export default function FeedbackCard() {
  const [category, setCategory] = useState<'suggestion' | 'bug' | 'feature' | 'general'>('suggestion');
  const [rating, setRating] = useState<number>(5);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          rating,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit feedback. Please try again.');
        return;
      }
      setSubject('');
      setMessage('');
      setRating(5);
      setCategory('suggestion');
      setSuccessMsg(data.message || 'Thank you for your feedback!');
    } catch {
      setErrorMsg('Network error while sending feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-1 flex items-center gap-2">
        <MessageSquarePlus className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
          Send Feedback
        </h2>
      </div>
      <p className="mb-4 text-[13px] text-slate-500 dark:text-slate-400">
        Share suggestions, feature requests, or report issues directly to the JobNova team.
      </p>

      {errorMsg && (
        <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as typeof category)}
              className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-sm font-normal text-slate-900 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="suggestion">Suggestion</option>
              <option value="feature">Feature Request</option>
              <option value="bug">Bug Report</option>
              <option value="general">General Feedback</option>
            </select>
          </label>

          <div className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>Rating</span>
            <div className="flex h-9 items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} out of 5`}
                  aria-pressed={rating === star}
                  onClick={() => setRating(star)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Star
                    className={`h-4.5 w-4.5 ${
                      star <= rating
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {rating}/5
              </span>
            </div>
          </div>
        </div>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span>Subject *</span>
          <input
            type="text"
            required
            minLength={3}
            maxLength={140}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief summary of your feedback"
            className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span>Message *</span>
          <textarea
            required
            minLength={8}
            maxLength={2000}
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share details so we can act on your feedback..."
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[38px] items-center rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {submitting ? 'Submitting...' : 'Submit Feedback'}
          </button>
        </div>
      </form>
    </div>
  );
}
