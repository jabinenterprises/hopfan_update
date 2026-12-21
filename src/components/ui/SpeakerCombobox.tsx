import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, Loader2, X } from "lucide-react";

export interface SpeakerComboboxProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  placeholder?: string;
  disabled?: boolean;
}

export default function SpeakerCombobox({
  id,
  value,
  onChange,
  options,
  loading = false,
  error = "",
  onRetry,
  placeholder = "Select a leader or type speaker name",
  disabled = false,
}: SpeakerComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const [open, setOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const filteredOptions = useMemo(() => {
    const query = isFiltering ? value.trim().toLowerCase() : "";
    if (!query) return options;
    return options.filter((name) => name.toLowerCase().includes(query));
  }, [options, value, isFiltering]);

  const trimmedValue = value.trim();
  const hasExactMatch = useMemo(
    () => options.some((name) => name.toLowerCase() === trimmedValue.toLowerCase()),
    [options, trimmedValue]
  );

  // Close on outside click
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setIsFiltering(false);
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  // Keep highlighted option visible when navigating via keyboard
  useEffect(() => {
    if (!open || highlightedIndex < 0 || !listRef.current) return;
    const item = listRef.current.querySelector<HTMLElement>(`[data-option-index="${highlightedIndex}"]`);
    item?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex]);

  const handleSelect = (name: string) => {
    onChange(name);
    setOpen(false);
    setIsFiltering(false);
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  const handleToggle = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      setIsFiltering(false);
      setHighlightedIndex(-1);
    } else {
      setOpen(true);
      setIsFiltering(false);
      setHighlightedIndex(-1);
      inputRef.current?.focus();
    }
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value);
    setIsFiltering(true);
    setHighlightedIndex(-1);
    if (!open) {
      setOpen(true);
    }
  };

  const handleClear = () => {
    if (disabled) return;
    onChange("");
    setIsFiltering(false);
    setHighlightedIndex(-1);
    setOpen(true);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setIsFiltering(false);
        setHighlightedIndex(filteredOptions.length > 0 ? 0 : -1);
        return;
      }
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setIsFiltering(false);
        setHighlightedIndex(filteredOptions.length > 0 ? filteredOptions.length - 1 : -1);
        return;
      }
      if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
      }
      return;
    }

    if (event.key === "Enter" && open) {
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        event.preventDefault();
        handleSelect(filteredOptions[highlightedIndex]);
      } else {
        // Keep manually entered speaker name and close dropdown without submitting the form
        event.preventDefault();
        setOpen(false);
        setIsFiltering(false);
        setHighlightedIndex(-1);
      }
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setIsFiltering(false);
      setHighlightedIndex(-1);
    }
  };

  const activeDescendant =
    open && highlightedIndex >= 0 && highlightedIndex < filteredOptions.length
      ? `${listboxId}-option-${highlightedIndex}`
      : undefined;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendant}
          autoComplete="off"
          value={value}
          onChange={handleInputChange}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setIsFiltering(false);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={`admin-field ${value && !disabled ? "pr-16" : "pr-10"}`}
        />

        <div className="absolute right-2 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear speaker"
              className="p-1 text-gray-400 hover:text-gray-700 rounded transition-colors"
              tabIndex={-1}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggle}
            disabled={disabled}
            aria-label={open ? "Close leadership speaker list" : "Open leadership speaker list"}
            className="p-1 text-gray-500 hover:text-[#111111] disabled:text-gray-300 rounded transition-colors"
            tabIndex={-1}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
            ) : (
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
              />
            )}
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute z-40 mt-1.5 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
          {loading ? (
            <div className="px-3.5 py-3 text-sm text-church-medium-gray flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#A82626]" />
              <span>Loading leaders…</span>
            </div>
          ) : error ? (
            <div className="px-3.5 py-3 text-xs text-amber-900 bg-amber-50 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  {error} You can still type a speaker name manually.
                </span>
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="text-xs font-semibold text-[#A82626] hover:underline"
                >
                  Retry loading leaders
                </button>
              )}
            </div>
          ) : (
            <ul
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label="Leadership speakers"
              className="max-h-56 overflow-y-auto py-1 divide-y divide-gray-50"
            >
              {filteredOptions.map((name, index) => {
                const isSelected = name.toLowerCase() === trimmedValue.toLowerCase();
                const isHighlighted = index === highlightedIndex;
                return (
                  <li
                    key={name}
                    id={`${listboxId}-option-${index}`}
                    data-option-index={index}
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(event) => {
                      // Prevent input blur before selection completes
                      event.preventDefault();
                      handleSelect(name);
                    }}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    className={`px-3.5 py-2.5 text-sm cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                      isHighlighted
                        ? "bg-[#FAF4F4] text-[#A82626]"
                        : isSelected
                          ? "bg-gray-50 text-[#111111] font-medium"
                          : "text-[#111111] hover:bg-gray-50"
                    }`}
                  >
                    <span className="truncate">{name}</span>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#A82626] shrink-0" />
                    )}
                  </li>
                );
              })}

              {options.length === 0 && (
                <li className="px-3.5 py-3 text-xs text-church-medium-gray">
                  No leaders found in Leadership yet. You can type a speaker name manually.
                </li>
              )}

              {options.length > 0 && filteredOptions.length === 0 && trimmedValue && (
                <li
                  onMouseDown={(event) => {
                    event.preventDefault();
                    setOpen(false);
                    setIsFiltering(false);
                    setHighlightedIndex(-1);
                  }}
                  className="px-3.5 py-2.5 text-xs text-church-medium-gray cursor-pointer hover:bg-gray-50"
                >
                  No matching leader. Keep{" "}
                  <span className="font-semibold text-[#111111]">“{trimmedValue}”</span> as a custom speaker.
                </li>
              )}

              {options.length > 0 && filteredOptions.length > 0 && trimmedValue && !hasExactMatch && (
                <li
                  onMouseDown={(event) => {
                    event.preventDefault();
                    setOpen(false);
                    setIsFiltering(false);
                    setHighlightedIndex(-1);
                  }}
                  className="px-3.5 py-2 text-xs text-church-medium-gray bg-gray-50/70 cursor-pointer hover:bg-gray-100/70"
                >
                  Use custom speaker{" "}
                  <span className="font-semibold text-[#111111]">“{trimmedValue}”</span>
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
