export function Cat() {
  return (
    <svg
      width="96"
      height="80"
      viewBox="0 0 110 90"
      aria-label="陪你下班的小猫"
    >
      <ellipse cx="55" cy="80" rx="49" ry="6" fill="#eda94b" />
      <path
        d="M72 73Q111 77 97 48"
        fill="none"
        stroke="#3a3046"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M12 45L15 12Q16 7 21 10L39 23Q51 20 62 23L80 9Q85 6 85 13L88 46Q93 80 52 80Q6 81 12 45"
        fill="#392f43"
      />
      <path d="M21 29L21 18L31 26M69 26L80 17L79 30" fill="#ffa394" />
      <g className="eyes">
        {[33, 67].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="43" rx="6" ry="9" fill="#fff7da" />
            <ellipse cx={x + 1} cy="44" rx="3" ry="6" fill="#392f43" />
          </g>
        ))}
      </g>
      <path d="M46 48h8l-4 4" fill="#ffaca4" />
      <path
        d="M43 54q3 4 7-2q4 6 7 2"
        stroke="#fff"
        fill="none"
        strokeLinecap="round"
      />
      <g fill="#fff5dc">
        {[33, 66].map((x) => (
          <ellipse key={x} cx={x} cy="76" rx="11" ry="6" />
        ))}
      </g>
      <path fill="#fff" d="M97 6l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" />
    </svg>
  );
}
