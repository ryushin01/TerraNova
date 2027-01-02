// 낙하산으로 내려오는 귀환선과 쏘아 올리는 로켓 그림.

import css from './mission.module.css'

/** 낙하산 셋에 매달려 내려오는 귀환선. 고른 자리의 표시 위에 그림 */
export function Capsule() {
  return (
    <svg className={css.capsule} viewBox="0 0 120 170" aria-hidden="true">
      <g fill="none" stroke="rgb(233 241 255 / 70%)" strokeWidth="1">
        <path d="M22 48 60 126M60 42v84M98 48 60 126M8 46l52 80M112 46l-52 80" />
      </g>
      <g stroke="#1b0d06" strokeWidth="1">
        <path
          d="M2 48a22 22 0 0 1 42 0c-7-4-14-4-21 0-7-4-14-4-21 0Z"
          fill="#ff8a4c"
        />
        <path
          d="M76 48a22 22 0 0 1 42 0c-7-4-14-4-21 0-7-4-14-4-21 0Z"
          fill="#ff8a4c"
        />
        <path
          d="M34 42a26 26 0 0 1 52 0c-8-5-17-5-26 0-9-5-18-5-26 0Z"
          fill="#fff1de"
        />
      </g>
      <path
        d="M50 126h20l10 24a20 6 0 0 1-40 0Z"
        fill="#d9e3f2"
        stroke="#0b1322"
      />
      <path d="M40 150a20 6 0 0 0 40 0l-2 7a18 5 0 0 1-36 0Z" fill="#6d4630" />
      <circle cx="60" cy="138" r="4" fill="#123a63" stroke="#8fcbff" />
    </svg>
  )
}

/** 타이탄 3E 로켓: 양옆의 고체 로켓과 흰 머리 덮개 */
export function Rocket() {
  return (
    <svg className={css.rocket} viewBox="0 0 80 240" aria-hidden="true">
      <g className={css.flame}>
        <path d="M14 150q10 40 6 84-10-30-12-84Z" fill="#ffb454" />
        <path d="M66 150q-10 40-6 84 10-30 12-84Z" fill="#ffb454" />
        <path d="M30 146q10 60 10 90 0-30 10-90Z" fill="#fff1c9" />
      </g>
      <g stroke="#0b1322" strokeWidth="1">
        <path d="M31 40q0-26 9-38 9 12 9 38Z" fill="#f4f7fc" />
        <rect x="31" y="40" width="18" height="108" fill="#dfe6f1" />
        <rect x="31" y="74" width="18" height="10" fill="#b9c6da" />
        <path d="M8 76q6-14 6-14 6 14 6 14v76H8Z" fill="#f4f7fc" />
        <path d="M60 76q6-14 6-14 6 14 6 14v76H60Z" fill="#f4f7fc" />
      </g>
      <path d="M38 96h4v34h-4Z" fill="#c8443a" />
    </svg>
  )
}
