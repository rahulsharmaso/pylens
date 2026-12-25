import type { ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes } from "react"

const focus = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--geist-blue-700)]"
const field = `w-full rounded-[var(--geist-radius-sm)] border border-[var(--geist-gray-alpha-300)] bg-[var(--geist-background-100)] px-3 py-2 text-sm leading-6 placeholder:text-[var(--geist-gray-700)] ${focus}`

export const panel =
  "rounded-[var(--geist-radius-md)] border border-[var(--geist-gray-alpha-200)] bg-[var(--geist-background-200)]"

const variants = {
  primary: "bg-[var(--geist-primary)] text-[var(--geist-background-100)] hover:opacity-90",
  secondary: "border border-[var(--geist-gray-alpha-300)] hover:bg-[var(--geist-gray-alpha-100)]",
  quiet: "text-[var(--geist-gray-900)] hover:bg-[var(--geist-gray-alpha-100)] hover:text-[var(--geist-primary)]",
}

export function Button({
  variant = "secondary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return (
    <button
      type={type}
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-[var(--geist-radius-sm)] px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${focus} ${variants[variant]} ${className}`}
      {...props}
    />
  )
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${field} ${className}`} {...props} />
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${field} resize-y ${className}`} {...props} />
}

export function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      <span className="mb-1.5 block text-[var(--geist-gray-900)]">{text}</span>
      {children}
    </label>
  )
}
