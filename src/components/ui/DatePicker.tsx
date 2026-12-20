import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  formatDatePartsToDDMMYYYY,
  formatToDDMMYYYY,
  isValidCalendarDate,
  parseAppDate,
} from "../../utils/dateFormatter";

export interface DatePickerProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  required?: boolean;
  minYear?: number;
  maxYear?: number;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parseStrictDDMMYYYY(raw?: string | null): Date | null {
  if (!raw) return null;
  const normalized = formatToDDMMYYYY(raw);
  const match = normalized.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (match) {
    const [, d, m, y] = match;
    if (!isValidCalendarDate(Number(d), Number(m), Number(y))) return null;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }
  return null;
}

export default function DatePicker({
  id,
  value,
  onChange,
  placeholder = "DD-MM-YYYY",
  disabled = false,
  error,
  required = false,
  minYear = 1990,
  maxYear = new Date().getFullYear() + 5,
}: DatePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => parseStrictDDMMYYYY(value), [value]);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [viewYear, setViewYear] = useState<number>(() =>
    selectedDate ? selectedDate.getFullYear() : today.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    selectedDate ? selectedDate.getMonth() : today.getMonth()
  );

  // Sync displayed calendar month/year whenever the external value changes to a valid date
  useEffect(() => {
    if (selectedDate) {
      setViewYear(selectedDate.getFullYear());
      setViewMonth(selectedDate.getMonth());
    }
  }, [selectedDate?.getTime()]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    const start = Math.min(minYear, viewYear);
    const end = Math.max(maxYear, viewYear);
    for (let y = end; y >= start; y--) {
      years.push(y);
    }
    return years;
  }, [minYear, maxYear, viewYear]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(new Date(viewYear, viewMonth, day));
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      const target = selectedDate ?? parseAppDate(value) ?? today;
      if (target && !isNaN(target.getTime())) {
        setViewYear(target.getFullYear());
        setViewMonth(target.getMonth());
      }
    }
    setOpen((prev) => !prev);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => Math.max(y - 1, 1900));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => Math.min(y + 1, 2100));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDate = (date: Date) => {
    onChange(formatDatePartsToDDMMYYYY(date));
    setOpen(false);
  };

  const handleClear = () => {
    onChange("");
    setOpen(false);
  };

  const handleToday = () => {
    handleSelectDate(today);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.value);
  };

  const handleInputBlur = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    // Normalize ISO/slash strings into DD-MM-YYYY without modifying custom valid legacy years
    const normalized = formatToDDMMYYYY(trimmed);
    if (normalized !== value) {
      onChange(normalized);
    }
  };

  const isSameDay = (a: Date | null, b: Date | null) =>
    Boolean(
      a &&
        b &&
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required={required}
          disabled={disabled}
          value={value}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          onClick={() => {
            if (!disabled) setOpen(true);
          }}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={`admin-field pr-16 ${error ? "has-error" : ""}`.trim()}
        />
        <div className="absolute right-2 flex items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear date"
              className="p-1 text-gray-400 hover:text-gray-700 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleToggle}
            disabled={disabled}
            aria-label="Open calendar"
            className="p-1 text-gray-500 hover:text-[#A82626] rounded transition-colors disabled:opacity-50"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div
          role="dialog"
          aria-label="Choose sermon date"
          className="absolute left-0 right-0 sm:right-auto sm:w-72 mt-1.5 z-50 bg-white border border-gray-200 rounded-xl shadow-xl p-3"
        >
          {/* Header: Month / Year controls */}
          <div className="flex items-center justify-between gap-1 mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-700 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Select month"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-semibold text-church-dark bg-gray-50 border border-gray-200 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-[#A82626]/30"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select year"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="text-xs font-semibold text-church-dark bg-gray-50 border border-gray-200 rounded-md px-1.5 py-1 focus:outline-none focus:ring-2 focus:ring-[#A82626]/30"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-700 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="text-[11px] font-semibold text-church-medium-gray py-1"
              >
                {day}
              </span>
            ))}
          </div>

          {/* Day buttons */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {calendarCells.map((cell, index) => {
              if (!cell) {
                return <div key={`empty-${index}`} className="h-8" />;
              }
              const selected = isSameDay(cell, selectedDate);
              const isToday = isSameDay(cell, today);

              return (
                <button
                  key={cell.toISOString()}
                  type="button"
                  onClick={() => handleSelectDate(cell)}
                  aria-label={formatDatePartsToDDMMYYYY(cell)}
                  aria-pressed={selected}
                  className={`h-8 w-full rounded-lg text-xs font-medium transition-colors ${
                    selected
                      ? "bg-[#A82626] text-white font-semibold"
                      : isToday
                        ? "bg-red-50 text-[#A82626] font-semibold border border-[#A82626]/30"
                        : "text-church-dark hover:bg-gray-100"
                  }`}
                >
                  {cell.getDate()}
                </button>
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-100 text-xs">
            <button
              type="button"
              onClick={handleClear}
              className="text-church-medium-gray hover:text-church-dark font-medium px-2 py-1 rounded hover:bg-gray-100 transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="text-[#A82626] hover:text-[#7F1D1D] font-semibold px-2 py-1 rounded hover:bg-red-50 transition-colors"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
