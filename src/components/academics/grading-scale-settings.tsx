'use client';

import { Check, GraduationCap, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Loader } from '@/components/loader';
import {
  getGradingScale,
  saveGradingScale,
  type GradeBand,
  type GradingPresetKey,
  type GradingScaleResponse,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';

type Choice = GradingPresetKey | 'custom';

interface DraftBand {
  min: string;
  grade: string;
  remark: string;
}

const toDraft = (bands: GradeBand[]): DraftBand[] =>
  bands.map((band) => ({ min: String(band.min), grade: band.grade, remark: band.remark ?? '' }));

const sameBands = (draft: DraftBand[], bands: GradeBand[]) =>
  draft.length === bands.length
  && draft.every((band, index) =>
    Number(band.min) === bands[index].min
    && band.grade.trim() === bands[index].grade
    && band.remark.trim() === (bands[index].remark ?? ''));

/** Settings → Grading: the one grading scale the whole school uses on results and report cards. */
export function GradingScaleSettings() {
  const [data, setData] = useState<GradingScaleResponse | null>(null);
  const [choice, setChoice] = useState<Choice>('standard');
  const [draft, setDraft] = useState<DraftBand[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    getGradingScale(token)
      .then((res) => {
        setData(res);
        setChoice(res.preset);
        setDraft(toDraft(res.bands));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'The grading scale could not be loaded.'));
  }, []);

  const preset = data?.presets.find((item) => item.key === choice);
  // Editing a ready-made scale makes it the school's own.
  const effectiveChoice: Choice = preset && !sameBands(draft, preset.bands) ? 'custom' : choice;
  const ordered = useMemo(
    () => draft.map((band, index) => ({ band, index })).sort((a, b) => Number(b.band.min) - Number(a.band.min)),
    [draft],
  );
  const savedUnchanged =
    data !== null && effectiveChoice === data.preset && sameBands(draft, data.bands);

  function pick(next: Choice) {
    setChoice(next);
    const nextPreset = data?.presets.find((item) => item.key === next);
    if (nextPreset) setDraft(toDraft(nextPreset.bands));
  }

  function updateBand(index: number, field: keyof DraftBand, value: string) {
    setDraft((current) => current.map((band, i) => (i === index ? { ...band, [field]: value } : band)));
  }

  async function save() {
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    try {
      const bands = draft.map((band) => ({
        min: Number(band.min),
        grade: band.grade,
        ...(band.remark.trim() ? { remark: band.remark } : {}),
      }));
      const saved = await saveGradingScale(token, { preset: effectiveChoice, bands });
      setData((current) => (current ? { ...current, preset: saved.preset as Choice, bands: saved.bands } : current));
      setChoice(saved.preset as Choice);
      setDraft(toDraft(saved.bands));
      toast.success('Grading scale saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The grading scale could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  if (!data) {
    return error ? (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
    ) : (
      <Loader block />
    );
  }

  const options: { key: Choice; name: string; description: string }[] = [
    ...data.presets,
    { key: 'custom', name: 'Your Own Scale', description: 'Set your own grades, cut-offs and remarks.' },
  ];

  return (
    <div className="space-y-5 rounded-2xl border border-[var(--krakye-border)] bg-[var(--krakye-surface)] p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)]">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[var(--krakye-text)]">Grading Scale</h2>
          <p className="mt-0.5 text-sm leading-relaxed text-[var(--krakye-muted)]">
            One scale for the whole school, used for subject grades on results and report cards. Results already
            released keep the grades they were released with.
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {options.map((option) => {
          const selected = effectiveChoice === option.key;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => pick(option.key)}
              aria-pressed={selected}
              className={`rounded-2xl border p-3.5 text-left transition ${
                selected
                  ? 'border-[var(--krakye-purple)] bg-[var(--krakye-tint)]/60 ring-2 ring-[var(--krakye-purple)]/15'
                  : 'border-[var(--krakye-border)] hover:bg-[var(--krakye-bg)]'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--krakye-text)]">{option.name}</span>
                {selected ? <Check className="h-4 w-4 shrink-0 text-[var(--krakye-purple)]" /> : null}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-[var(--krakye-muted)]">{option.description}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)]">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-[var(--krakye-bg)] text-xs font-semibold text-[var(--krakye-muted)]">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Score Range</th>
              <th className="px-4 py-2.5 font-semibold">Grade</th>
              <th className="px-4 py-2.5 font-semibold">Remark</th>
              <th className="w-12 px-4 py-2.5">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--krakye-border)]">
            {ordered.map(({ band, index }, position) => {
              const upper = position === 0 ? 100 : Number(ordered[position - 1].band.min);
              return (
                <tr key={index}>
                  <td className="whitespace-nowrap px-4 py-2">
                    <span className="inline-flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
                      From
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={band.min}
                        onChange={(event) => updateBand(index, 'min', event.target.value)}
                        aria-label="Starts at score"
                        className="w-16 rounded-lg border border-[var(--krakye-border)] px-2 py-1.5 text-sm text-[var(--krakye-text)]"
                      />
                      {position === 0 ? 'to 100' : `up to ${upper}`}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <input
                      value={band.grade}
                      maxLength={10}
                      onChange={(event) => updateBand(index, 'grade', event.target.value)}
                      aria-label="Grade"
                      className="w-20 rounded-lg border border-[var(--krakye-border)] px-2 py-1.5 text-sm font-semibold text-[var(--krakye-text)]"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <input
                      value={band.remark}
                      maxLength={40}
                      onChange={(event) => updateBand(index, 'remark', event.target.value)}
                      aria-label="Remark"
                      placeholder="e.g. Excellent"
                      className="w-full min-w-[160px] rounded-lg border border-[var(--krakye-border)] px-2 py-1.5 text-sm text-[var(--krakye-text)]"
                    />
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setDraft((current) => current.filter((_, i) => i !== index))}
                      disabled={draft.length <= 2}
                      aria-label={`Remove grade ${band.grade}`}
                      className="rounded-full p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setDraft((current) => [...current, { min: '', grade: '', remark: '' }])}
          disabled={draft.length >= 15}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] px-4 py-2 text-xs font-semibold text-[var(--krakye-text)] hover:bg-[var(--krakye-bg)] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Grade
        </button>
        <div className="flex items-center gap-3">
          <p className="text-xs text-[var(--krakye-muted)]">The lowest grade starts at 0.</p>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || savedUnchanged}
            className="rounded-full bg-[var(--krakye-purple)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Scale'}
          </button>
        </div>
      </div>
    </div>
  );
}
