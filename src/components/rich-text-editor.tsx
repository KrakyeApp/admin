'use client';

import {
  type LucideIcon,
  Bold,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Underline,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeRichHtml(value: string): string {
  if (!value) return '';
  const hasTags = /<[a-z][\s\S]*>/i.test(value);
  if (!hasTags) {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br />');
  }
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed)[\s\S]*?>[\s\S]*?<\/\1>/gi, '')
    .replace(/\son\w+=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi, 'href="#"');
}

type ToolbarItem =
  | { kind: 'exec'; label: string; icon: LucideIcon; command: string; commandValue?: string }
  | { kind: 'link'; label: string; icon: LucideIcon };

const TOOLBAR_ITEMS: ToolbarItem[] = [
  { kind: 'exec', label: 'Bold', icon: Bold, command: 'bold' },
  { kind: 'exec', label: 'Italic', icon: Italic, command: 'italic' },
  { kind: 'exec', label: 'Underline', icon: Underline, command: 'underline' },
  { kind: 'exec', label: 'Heading', icon: Heading2, command: 'formatBlock', commandValue: 'h3' },
  { kind: 'exec', label: 'Bullet List', icon: List, command: 'insertUnorderedList' },
  { kind: 'exec', label: 'Numbered List', icon: ListOrdered, command: 'insertOrderedList' },
  { kind: 'exec', label: 'Quote', icon: Quote, command: 'formatBlock', commandValue: 'blockquote' },
  { kind: 'link', label: 'Insert Link', icon: Link2 },
  { kind: 'exec', label: 'Clear Formatting', icon: RemoveFormatting, command: 'removeFormat' },
];

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeightClass?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write your news story...',
  minHeightClass = 'min-h-[180px]',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      const normalizedHtml = sanitizeRichHtml(value || '');
      if (el.innerHTML !== normalizedHtml) {
        el.innerHTML = normalizedHtml;
      }
      lastEmittedRef.current = value;
    }
  }, [value]);

  function exec(command: string, commandValue?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, commandValue);
    const nextHtml = el.innerHTML;
    lastEmittedRef.current = nextHtml;
    onChange(nextHtml);
  }

  function openLinkBar() {
    const el = editorRef.current;
    const selection = window.getSelection();
    if (el && selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
    setLinkUrl('https://');
    setLinkOpen((prev) => !prev);
  }

  function applyLink() {
    const trimmed = linkUrl.trim();
    if (!trimmed || trimmed === 'https://' || /^javascript:/i.test(trimmed)) {
      setLinkOpen(false);
      return;
    }
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const el = editorRef.current;
    if (el) {
      el.focus();
      const selection = window.getSelection();
      if (selection && savedRangeRef.current) {
        selection.removeAllRanges();
        selection.addRange(savedRangeRef.current);
      }
    }
    savedRangeRef.current = null;
    exec('createLink', normalized);
    setLinkOpen(false);
  }

  function runTool(item: ToolbarItem) {
    if (item.kind === 'link') {
      openLinkBar();
      return;
    }
    exec(item.command, item.commandValue);
  }

  const isEmpty = stripHtml(value).length === 0;

  return (
    <div className="rounded-2xl border border-[var(--krakye-border)] bg-white overflow-hidden focus-within:border-[var(--krakye-purple)] focus-within:ring-2 focus-within:ring-[var(--krakye-purple)]/15 transition">
      <div className="flex flex-wrap items-center gap-1 border-b border-gray-100 bg-gray-50/80 px-2.5 py-2">
        {TOOLBAR_ITEMS.map((tool) => {
          const Icon = tool.icon;
          const isActive = tool.kind === 'link' && linkOpen;
          return (
            <button
              key={tool.label}
              type="button"
              title={tool.label}
              aria-label={tool.label}
              onMouseDown={(e) => {
                e.preventDefault();
                runTool(tool);
              }}
              className={`p-1.5 rounded-full transition cursor-pointer ${
                isActive
                  ? 'bg-purple-100 text-[var(--krakye-purple)]'
                  : 'text-gray-600 hover:bg-purple-50 hover:text-[var(--krakye-purple)]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </div>

      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-purple-50/50 px-3 py-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setLinkOpen(false);
              }
            }}
            placeholder="https://example.com"
            autoFocus
            className="flex-1 min-w-[180px] rounded-full border border-[var(--krakye-border)] bg-white px-3 py-1 text-xs text-[var(--krakye-text)] focus:outline-none focus:border-[var(--krakye-purple)]"
          />
          <button
            type="button"
            onClick={applyLink}
            className="px-3 py-1 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition"
          >
            Add Link
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            aria-label="Close link input"
            className="p-1 rounded-full text-gray-500 hover:bg-white hover:text-gray-700 cursor-pointer transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="relative">
        {isEmpty && (
          <span className="pointer-events-none absolute left-4 top-3.5 text-sm text-gray-400">
            {placeholder}
          </span>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => {
            const html = e.currentTarget.innerHTML;
            lastEmittedRef.current = html;
            onChange(html);
          }}
          className={`${minHeightClass} px-4 py-3.5 text-sm text-[var(--krakye-text)] leading-relaxed outline-none [&_h3]:text-base [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-purple-300 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-gray-600 [&_blockquote]:my-2 [&_a]:text-[var(--krakye-purple)] [&_a]:underline`}
        />
      </div>
    </div>
  );
}
