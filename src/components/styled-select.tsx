'use client';

import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  Children,
  Fragment,
  isValidElement,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react';

interface NativeOptionProps {
  value?: string | number;
  disabled?: boolean;
  children?: ReactNode;
}

interface SelectOption {
  token: string;
  value: string;
  label: ReactNode;
  textValue: string;
  disabled?: boolean;
}

interface StyledSelectProps {
  children: ReactNode;
  value?: string | number;
  onChange?: (event: { target: { value: string } }) => void;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  'aria-label'?: string;
}

function getTextContent(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') {
        return String(child);
      }

      if (isValidElement<{ children?: ReactNode }>(child)) {
        return getTextContent(child.props.children);
      }

      return '';
    })
    .join('');
}

function collectOptions(children: ReactNode): ReactElement<NativeOptionProps>[] {
  const options: ReactElement<NativeOptionProps>[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement<NativeOptionProps>(child)) {
      return;
    }

    if (child.type === 'option') {
      options.push(child);
    } else if (child.type === Fragment) {
      options.push(...collectOptions(child.props.children));
    }
  });

  return options;
}

export function StyledSelect({
  children,
  value,
  onChange,
  className,
  disabled,
  required,
  id,
  'aria-label': ariaLabel,
}: StyledSelectProps) {
  const options = useMemo(
    () =>
      collectOptions(children).map((option, index) => {
        const label = option.props.children;
        const optionValue = option.props.value ?? getTextContent(label);

        return {
          token: `option-${index}`,
          value: String(optionValue),
          label,
          textValue: getTextContent(label) || String(optionValue),
          disabled: option.props.disabled,
        };
      }),
    [children],
  );

  const selectedOption = options.find((option) => option.value === String(value ?? ''));
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="relative">
      <SelectPrimitive.Root
        value={selectedOption?.token}
        onValueChange={(token) => {
          const option = options.find((item) => item.token === token);
          if (option) {
            onChange?.({ target: { value: option.value } });
          }
        }}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          ref={triggerRef}
          id={id}
          aria-label={ariaLabel}
          aria-required={required || undefined}
          className={`inline-flex min-w-0 items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--krakye-purple)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${className ?? ''}`}
        >
          <SelectPrimitive.Value className="min-w-0 flex-1 truncate" />
          <SelectPrimitive.Icon aria-hidden="true" className="shrink-0">
            <ChevronDown className="h-4 w-4 opacity-70" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            side="bottom"
            avoidCollisions={false}
            sideOffset={4}
            className="z-[100] min-w-[8rem] overflow-hidden rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-surface)] text-[var(--krakye-text)] shadow-xl"
            style={{
              width: 'var(--radix-select-trigger-width)',
              maxHeight: 'min(280px, var(--radix-select-content-available-height))',
            }}
          >
            <SelectPrimitive.ScrollUpButton className="flex items-center justify-center py-1 text-[var(--krakye-muted)]">
              <ChevronUp className="h-4 w-4" />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport className="p-1">
              {options.map((option: SelectOption) => (
                <SelectPrimitive.Item
                  key={option.token}
                  value={option.token}
                  textValue={option.textValue}
                  disabled={option.disabled}
                  className="relative flex w-full cursor-default select-none items-center rounded-lg py-2 pl-3 pr-8 text-sm outline-none data-[highlighted]:bg-[var(--krakye-tint)] data-[highlighted]:text-[var(--krakye-purple)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute right-2 inline-flex items-center">
                    <Check className="h-4 w-4" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className="flex items-center justify-center py-1 text-[var(--krakye-muted)]">
              <ChevronDown className="h-4 w-4" />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {required && (
        <select
          aria-hidden="true"
          tabIndex={-1}
          value={String(value ?? '')}
          required
          disabled={disabled}
          onChange={() => undefined}
          onInvalid={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
          className="pointer-events-none absolute h-px w-px opacity-0"
        >
          {options.map((option) => (
            <option key={option.token} value={option.value} disabled={option.disabled}>
              {option.textValue}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
