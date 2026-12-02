import React, { useState } from 'react';
import { BellRing, CheckCircle2, Clock, Mail, MonitorCheck, Save } from 'lucide-react';
import { useDocTrack } from '../../context/DocTrackContext';
import { formatDateTime } from '../../utils/fileUtils';

export const NotificationRulesView: React.FC = () => {
  const { notificationRules, updateNotificationRules } = useDocTrack();

  const [initialReminderHours, setInitialReminderHours] = useState(
    notificationRules.initialReminderHours
  );
  const [repeatReminderHours, setRepeatReminderHours] = useState(
    notificationRules.repeatReminderHours
  );
  const [escalationThresholdHours, setEscalationThresholdHours] = useState(
    notificationRules.escalationThresholdHours
  );
  const [emailEnabled, setEmailEnabled] = useState(notificationRules.emailEnabled);
  const [inAppEnabled, setInAppEnabled] = useState(notificationRules.inAppEnabled);
  const [savedBanner, setSavedBanner] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateNotificationRules({
        initialReminderHours: Math.max(1, Number(initialReminderHours) || 24),
        repeatReminderHours: Math.max(1, Number(repeatReminderHours) || 12),
        escalationThresholdHours: Math.max(
          Number(initialReminderHours) + 1,
          Number(escalationThresholdHours) || 48
        ),
        emailEnabled,
        inAppEnabled,
      });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 4500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-chmsu-700" />
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Notification & Escalation Rules
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Control when DocTrack alerts Office Staff/Approvers about pending documents and how
              delay escalation banners appear across CHMSU Talisay Campus.
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            Last updated by <strong>{notificationRules.updatedBy}</strong>
            <br />
            {formatDateTime(notificationRules.updatedAt)}
          </div>
        </div>

        {savedBanner && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Notification & escalation settings saved! Changes immediately govern Approver
            escalation banners and delayed-document counts.
          </div>
        )}

        {/* Reminder Intervals */}
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Clock className="h-4 w-4 text-chmsu-700" />
              Initial Reminder Interval (Hours)
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              Hours a document may stay in an office before triggering its first delay reminder.
            </p>
            <input
              type="number"
              min={1}
              max={168}
              value={initialReminderHours}
              onChange={(e) => setInitialReminderHours(Number(e.target.value))}
              className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono-code text-base font-bold text-slate-900 focus:border-chmsu-600 focus:outline-none"
            />
            <div className="mt-2 flex gap-1.5">
              {[12, 24, 36, 48].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setInitialReminderHours(h)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                    initialReminderHours === h
                      ? 'bg-chmsu-700 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-chmsu-50'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <BellRing className="h-4 w-4 text-amber-600" />
              Repeat Reminder Interval (Hours)
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              Frequency of follow-up reminders after the initial alert until the office acts.
            </p>
            <input
              type="number"
              min={1}
              max={72}
              value={repeatReminderHours}
              onChange={(e) => setRepeatReminderHours(Number(e.target.value))}
              className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono-code text-base font-bold text-slate-900 focus:border-chmsu-600 focus:outline-none"
            />
            <div className="mt-2 flex gap-1.5">
              {[6, 12, 24].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setRepeatReminderHours(h)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                    repeatReminderHours === h
                      ? 'bg-chmsu-700 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-chmsu-50'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Clock className="h-4 w-4 text-rose-600" />
              Executive Escalation Threshold (Hours)
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              Elapsed office duration that triggers high-priority red escalation banners.
            </p>
            <input
              type="number"
              min={2}
              max={240}
              value={escalationThresholdHours}
              onChange={(e) => setEscalationThresholdHours(Number(e.target.value))}
              className="mt-3 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono-code text-base font-bold text-slate-900 focus:border-chmsu-600 focus:outline-none"
            />
            <div className="mt-2 flex gap-1.5">
              {[36, 48, 72].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setEscalationThresholdHours(h)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                    escalationThresholdHours === h
                      ? 'bg-chmsu-700 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-chmsu-50'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Notification Channel Toggles */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h3 className="font-display text-base font-bold text-slate-900">
          Delivery Channel Toggles
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Select how reminders and delay escalations are delivered to CHMSU Talisay personnel.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chmsu-100 text-chmsu-800">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Institutional Email Notifications
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Dispatches automated SLA reminders and escalation digests to assigned{' '}
                  <span className="font-mono-code">@chmsu.edu.ph</span> email addresses.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={emailEnabled}
              onClick={() => setEmailEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                emailEnabled ? 'bg-chmsu-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                  emailEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <MonitorCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  DocTrack In-App Notifications
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Displays live escalation banners and overdue queue highlights inside the Staff /
                  Approver Dashboard.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={inAppEnabled}
              onClick={() => setInAppEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                inAppEnabled ? 'bg-chmsu-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                  inAppEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Policy Preview + Save */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-chmsu-200 bg-chmsu-50/50 p-4">
        <div className="text-xs text-chmsu-950">
          <strong>Active Schedule Preview:</strong> First alert at{' '}
          <strong>{initialReminderHours}h</strong> → Repeat every{' '}
          <strong>{repeatReminderHours}h</strong> → Escalate at{' '}
          <strong>{escalationThresholdHours}h</strong> via{' '}
          <strong>
            {[emailEnabled && 'Email', inAppEnabled && 'In-App'].filter(Boolean).join(' & ') ||
              'No channels enabled'}
          </strong>
          .
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-chmsu-700 px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-chmsu-800 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Notification Rules'}
        </button>
      </div>
    </form>
  );
};
