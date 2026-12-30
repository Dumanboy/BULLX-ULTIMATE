export default function FlashLoanLogo({ className = "size-9" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Flash Loan"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="flash-loan-cyan" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#31E8DE" />
          <stop offset="1" stopColor="#159BDA" />
        </linearGradient>
        <linearGradient id="flash-loan-lime" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#D7FF54" />
          <stop offset="1" stopColor="#24E7A8" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="17" fill="#071321" stroke="#1B5265" strokeWidth="1.5" />
      <path d="M12 25C17 12 31 12 43 21L53 29C62 36 57 51 46 52C41 52 37 50 32 46L15 34C10 30 10 27 12 25Z"
        fill="none" stroke="url(#flash-loan-cyan)" strokeWidth="5.3" strokeLinecap="round" />
      <path d="M52 25C47 12 33 12 21 21L11 29C2 36 7 51 18 52C23 52 27 50 32 46L49 34C54 30 54 27 52 25Z"
        fill="none" stroke="#1579B7" strokeWidth="4.3" strokeLinecap="round" />
      <path d="M35 7L21 33H31L27 57L46 28H35L41 7Z" fill="url(#flash-loan-lime)" stroke="#D7FF8A" strokeWidth="0.7" strokeLinejoin="round" />
    </svg>
  );
}
