import React, { forwardRef } from "react";

export interface FormGroupProps {
  children: React.ReactNode;
  className?: string;
}

export function FormGroup({ children, className = "" }: FormGroupProps) {
  return <div className={`admin-form-group ${className}`.trim()}>{children}</div>;
}

export interface FormLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  children: React.ReactNode;
  required?: boolean;
}

export function FormLabel({ children, required = false, className = "", ...props }: FormLabelProps) {
  return (
    <label className={`admin-label ${className}`.trim()} {...props}>
      <span>{children}</span>
      {required && <span className="admin-label-required" aria-hidden="true">*</span>}
    </label>
  );
}

export interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ className = "", error, ...props }, ref) => {
    return (
      <input
        ref={ref}
        aria-invalid={Boolean(error)}
        className={`admin-field ${error ? "has-error" : ""} ${className}`.trim()}
        {...props}
      />
    );
  }
);
TextInput.displayName = "TextInput";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className = "", error, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        aria-invalid={Boolean(error)}
        className={`admin-field resize-y ${error ? "has-error" : ""} ${className}`.trim()}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export interface SelectInputProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: string;
  children: React.ReactNode;
}

export const SelectInput = forwardRef<HTMLSelectElement, SelectInputProps>(
  ({ className = "", error, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        aria-invalid={Boolean(error)}
        className={`admin-field ${error ? "has-error" : ""} ${className}`.trim()}
        {...props}
      >
        {children}
      </select>
    );
  }
);
SelectInput.displayName = "SelectInput";

export interface FormHelperTextProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export function FormHelperText({ children, className = "", id }: FormHelperTextProps) {
  return (
    <p id={id} className={`admin-helper-text ${className}`.trim()}>
      {children}
    </p>
  );
}

export interface FormErrorMessageProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export function FormErrorMessage({ children, className = "", id }: FormErrorMessageProps) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className={`admin-error-text ${className}`.trim()}>
      {children}
    </p>
  );
}
