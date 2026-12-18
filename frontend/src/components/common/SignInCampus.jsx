import React from 'react';

const RESIDENCE_COLUMNS = [107, 143, 179, 215];
const RESIDENCE_FLOORS = [116, 151, 186, 221];
const LIT_ROOMS = new Set(['107-116', '179-151', '215-151', '143-186', '179-221']);

export default function SignInCampus() {
  return (
    <svg className="sign-in-campus" viewBox="0 0 600 360" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="campus-front" x2="0.85" y2="1">
          <stop stopColor="#6686da" />
          <stop offset="1" stopColor="#294785" />
        </linearGradient>
        <linearGradient id="campus-east" x2="1" y2="0.9">
          <stop stopColor="#5577c5" />
          <stop offset="1" stopColor="#2d4788" />
        </linearGradient>
        <linearGradient id="campus-ground" x2="1" y2="0">
          <stop stopColor="#132953" stopOpacity="0" />
          <stop offset=".23" stopColor="#213c78" />
          <stop offset=".8" stopColor="#254989" />
          <stop offset="1" stopColor="#132953" stopOpacity="0" />
        </linearGradient>
      </defs>

      <circle cx="462" cy="64" r="23" fill="#c7d5ff" opacity=".85" />
      <g fill="#7999ed" opacity=".3">
        <path className="campus-cloud campus-cloud--near" d="M51 65h77c-2-9-13-15-24-12-4-8-16-12-26-6-7-3-18 1-20 8-4 0-8 4-7 10Z" />
        <path className="campus-cloud campus-cloud--far" d="M346 86h105c-2-8-10-12-21-11-4-9-20-13-30-6-12-7-25-2-30 5-10-3-21 3-24 12Z" />
      </g>
      <path fill="#395896" opacity=".55" d="M14 282v-68h39v-30h36v31h22v67Zm258 0v-90h24v-31h27v12h31v109Zm221 0v-77h27v-37h27v18h30v38h19v58Z" />
      <path fill="url(#campus-ground)" d="M3 281h594v51H3z" />
      <path fill="#7393dc" opacity=".48" d="M66 297h471v3H66z" />
      <path fill="#1a315f" opacity=".65" d="M43 324h519v2H43z" />

      <path d="M84 97h171v186H84z" fill="url(#campus-front)" />
      <path d="m84 97 28-22h170l-27 22Z" fill="#9cb6fb" />
      <path d="m255 97 27-22v192l-27 16Z" fill="#243e79" />
      <path d="M84 264h171v19H84z" fill="#293b72" />
      {RESIDENCE_FLOORS.flatMap(y => RESIDENCE_COLUMNS.map(x => {
        const key = `${x}-${y}`;
        const lit = LIT_ROOMS.has(key);
        return (
          <g key={key}>
            <rect x={x - 2} y={y - 2} width="26" height="25" rx="2" fill="#253c74" />
            <rect x={x} y={y} width="22" height="21" rx="1" fill={lit ? '#ffdc95' : '#91a9e8'} opacity={lit ? 1 : 0.64}
              className={key === '179-151' || key === '143-186' ? 'campus-window' : undefined} />
            <path d={`M${x + 11} ${y}v21`} stroke="#344c83" strokeOpacity=".55" />
          </g>
        );
      }))}
      <path d="M153 255h31v28h-31z" fill="#172e60" />
      <path d="M152 254h33v4h-33z" fill="#9bb3f4" />

      <path d="M322 139h177v143H322z" fill="url(#campus-east)" />
      <path d="m322 139 27-21h177l-27 21Z" fill="#91adf5" />
      <path d="m499 139 27-21v147l-27 17Z" fill="#223d76" />
      <path d="M322 206h177v5H322z" fill="#263e77" />
      {[341, 390, 439].map((x, index) => (
        <g key={x}>
          <rect x={x} y="154" width="36" height="30" rx="2" fill="#253c74" />
          <rect x={x + 2} y="156" width="32" height="26" rx="1" fill={index === 1 ? '#ffdc95' : '#99b4fa'} opacity={index === 1 ? 1 : 0.64}
            className={index === 1 ? 'campus-window campus-window--late' : undefined} />
          <path d={`M${x + 18} 157v25`} stroke="#3d5489" strokeOpacity=".55" />
        </g>
      ))}
      <rect x="340" y="227" width="71" height="33" rx="2" fill="#1d386f" />
      <path d="M343 230h31v26h-31zm34 0h31v26h-31z" fill="#b0c6ff" opacity=".65" />
      <path d="M436 224h35v58h-35z" fill="#1a3063" />
      <path d="M439 226h11v47h-11zm16 0h12v47h-12z" fill="#f8d592" opacity=".8" />
      <path d="M426 220h55v6h-55z" fill="#a6bbfc" />

      <path d="M56 282v-45m246 45v-37m247 37v-43" stroke="#7399cd" strokeWidth="3" />
      <path d="M47 258c-14-5-10-28 1-34 4-12 21-12 25 0 12 8 10 28-4 34a22 22 0 0 1-22 0Zm245 8c-10-4-10-17-3-26 1-10 15-15 20-4 9 5 13 22 4 29-6 6-14 7-21 1Zm247-9c-12-5-12-25-2-31 3-10 19-12 24-1 10 6 11 22 1 30-6 6-16 7-23 2Z" fill="#558bbd" />

      <g transform="translate(131 312)">
        <g className="campus-walk">
          <ellipse cx="1" cy="4" rx="14" ry="3" fill="#0c1b3b" opacity=".6" />
          <g className="campus-facing">
            <g className="campus-step">
              <path d="M1-18-2-1h7" fill="none" stroke="#a8b8ff" strokeWidth="5" strokeLinecap="round" />
            </g>
            <g className="campus-step campus-step--other">
              <path d="M-4-18 2-1h6" fill="none" stroke="#d1dcff" strokeWidth="5" strokeLinecap="round" />
            </g>
            <path d="M-7-34q6-5 13 1l3 16H-8z" fill="#ffca78" />
            <path d="M-6-33q-10-4-11 5l1 10 10-1Z" fill="#76d1d4" />
            <path d="m4-30 8 8 3-1" fill="none" stroke="#edab80" strokeWidth="4" strokeLinecap="round" />
            <circle cx="1" cy="-42" r="7" fill="#efb28b" />
            <path d="M-6-42c-1-8 10-13 15-4l-2 2-7-2-4 6z" fill="#131e41" />
          </g>
        </g>
      </g>
    </svg>
  );
}
