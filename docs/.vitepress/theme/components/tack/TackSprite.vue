<script setup lang="ts">
  // Every static part of Tack, drawn once per page. Tack.vue composes instances from these
  // symbols with <use>. Mount it once per page (ThemeLayout does). Keep it rendered: clip paths
  // fail inside display: none. Parts are drawn facing right, lit from the upper right, in
  // viewBox units (0 0 420 420); joints and pivots are listed in rig.ts.
</script>

<template>
  <svg
    class="tk-sprite"
    aria-hidden="true"
    focusable="false"
    width="0"
    height="0"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <path
        id="tk-d0"
        d="M176,196 C206,200 240,206 258,226 C284,252 292,300 282,340 C272,378 240,396 202,398 C166,400 134,390 122,366 C110,340 112,300 122,268 C132,236 150,206 176,196 Z"
      />
      <path
        id="tk-d1"
        d="M196,80 C226,76 254,88 272,104 C290,118 308,132 322,148 C334,158 344,170 338,182 C330,194 312,196 296,198 C278,204 262,214 240,216 C214,218 190,210 174,194 C158,178 152,156 156,132 C160,106 172,84 196,80 Z"
      />
      <path
        id="tk-d2"
        d="M178,208 C162,236 154,280 158,326"
      />
      <path
        id="tk-d3"
        d="M246,208 C262,238 268,292 262,344"
      />
      <path
        id="tk-d4"
        d="M174,208 C192,222 230,224 252,212"
      />
      <path
        id="tk-d5"
        d="M299,185 C305,200 323,200 331,183 Z"
      />
      <path
        id="tk-d6"
        d="M-12.5,0 C-13.5,16.6 -11.9,33.1 -10.5,46 A10.5,10.5 0 0 0 10.5,46 C11.7,33.1 13.1,16.6 12.5,0 A12.5,12.5 0 0 0 -12.5,0 Z"
      />
      <path
        id="tk-d7"
        d="M-11.5,0 C-12.5,15.8 -11.2,31.7 -9.8,44 A9.8,9.8 0 0 0 9.8,44 C11,31.7 12.1,15.8 11.5,0 A11.5,11.5 0 0 0 -11.5,0 Z"
      />
      <path
        id="tk-d8"
        d="M-8.6,-1 C-10.6,5 -11,11 -10,16 C-9.6,19.6 -6.6,21.2 -4.6,19.2 C-3.6,22.6 0.4,23.6 1.8,20.6 C3.6,23.2 7.6,22.8 8.6,19.2 C9.4,16.6 9.6,14.2 9,12.2 C12,12 14,9 13,6 C12.2,2.6 10,1 8.6,0 Z"
      />
      <path
        id="tk-d9"
        d="M3.6,2.6 C7,3.4 9.4,6 10,9.4"
      />
      <path
        id="tk-d10"
        d="M-4.6,19.2 C-4.4,16.6 -4,15 -3.4,13.6 M1.8,20.6 C2,17.8 2.4,16.2 2.8,14.8"
      />
      <path
        id="tk-d11"
        d="M-9,-1 C-11,5 -11.6,12 -10,18 C-8.4,23 -2,24.6 3,23.6 C8,22.6 11.2,19 11.2,14 C11.2,9 10.6,4 9,-1 Z"
      />
      <path
        id="tk-d12"
        d="M3.4,2.6 C6.6,3.4 9,5.6 9.6,8.6"
      />
      <path
        id="tk-d13"
        d="M11,10.6 C7.6,10.2 4.6,10.8 2.6,12.6 M11,15.8 C7.8,15.4 5,16 3,17.6 M9.4,20.6 C7,20.4 5,20.8 3.6,21.8"
      />
      <path
        id="tk-d14"
        d="M9.6,3.6 C6.4,5 3.4,7.6 2,11"
      />
      <path
        id="tk-d15"
        d="M-8.6,-1 C-10.6,5 -10.6,12 -8.6,16 C-6.2,19.6 -1.2,19.2 0.8,17.2 C2.4,20.2 3.4,23.2 4.4,25.6 C5.4,27.8 8.2,27.4 8.6,25.2 C9.6,22 10.6,18.2 11.6,14.2 C12.6,10 11.6,5 9,-1 Z"
      />
      <path
        id="tk-d16"
        d="M3.4,2.6 C6.6,3.4 9,5.6 9.8,8.8"
      />
      <path
        id="tk-d17"
        d="M0.8,17.2 C1.6,14.6 2.4,13 3.6,12 M-8.6,16 C-6.4,14.4 -4.4,14 -2.6,14.4"
      />
      <path
        id="tk-d18"
        d="M-8,-1 C-10,4 -11,8 -12.6,10.6 C-15.6,13 -16,16.6 -13.6,17.6 C-11.6,18.4 -9.6,16 -8.6,14.6 C-9,19 -8.4,23 -5.4,23.4 C-2.6,23.6 -2,20 -2.2,17 C-1,21.4 1.4,24.6 4,23.6 C6.4,22.6 5.8,18.6 4.8,16 C7,19 10,20.6 11.8,19 C13.4,17.4 11.8,14 10.4,12.4 C13,11.8 16,10 15.8,7 C15.6,4.4 12.4,4.2 10.6,6 C10.2,3 9.4,1 8.6,-1 Z"
      />
      <path
        id="tk-d19"
        d="M150,392 C138,397 126,400 110,400"
      />
      <path
        id="tk-d20"
        d="M258,292 C286,302 318,304 352,296"
      />
      <path
        id="tk-d21"
        d="M352,296 C364,293 370,302 368,318"
      />
      <clipPath id="tk-cb"><use href="#tk-d0" /></clipPath>
      <clipPath id="tk-cf"><use href="#tk-d1" /></clipPath>
      <clipPath id="tk-cn">
        <ellipse
          rx="15.5"
          ry="19"
          transform="rotate(-8)"
        />
      </clipPath>
      <clipPath id="tk-cr">
        <ellipse
          rx="10.5"
          ry="14.5"
          transform="rotate(-10)"
        />
      </clipPath>
      <clipPath id="tk-cz">
        <ellipse
          rx="6.4"
          ry="7.4"
        />
      </clipPath>
      <symbol
        id="tk-shadow"
        overflow="visible"
      >
        <ellipse
          rx="128"
          ry="12"
        />
      </symbol>
      <symbol
        id="tk-pin"
        overflow="visible"
      >
        <path
          d="M0,0 L-40,0"
          stroke="#7D878E"
          stroke-width="3.4"
        />
        <path
          d="M0,0 L-40,0"
          stroke="#C9D0D5"
          stroke-width="1.5"
        />
        <circle
          r="8"
          style="fill: var(--pc, #eef1ec)"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <g style="transform: rotate(calc(var(--a, 0deg) * -1))">
          <path
            d="M7.2,-1 A7.4,7.4 0 0 1 -4,6.4 A9,9 0 0 0 7.2,-1 Z"
            opacity=".22"
          />
          <ellipse
            cx="2.6"
            cy="-2.8"
            rx="2.6"
            ry="1.9"
            fill="#fff"
            opacity=".9"
          />
        </g>
      </symbol>
      <symbol
        id="tk-sp1"
        overflow="visible"
      >
        <path
          d="M264,112 Q270,101 264,91 Q254,93 253,92 Q256,67 242,54 Q237,74 233,73 Q229,51 211,42 Q211,59 208,60 Q199,42 181,39 Q181,53 178,54 Q153,26 129,29 Q154,53 149,57 Q125,40 105,48 Q124,64 121,68 Q97,59 80,70 Q98,82 96,86 Q45,82 27,106 Q76,102 75,110 Q43,115 33,136 Q59,135 60,140 Q36,148 30,170 Q48,171 49,175 Q11,198 9,229 Q41,209 44,215 Q25,230 25,255 Q42,252 44,255 Q27,272 30,296 Q47,292 49,294 Q26,323 33,347 Q55,325 60,329 Q49,354 61,374 Q74,358 77,360 Q74,375 87,389 Q99,383 102,384 Q106,409 126,419 Q125,399 128,398 Q134,412 149,415 Q148,405 150,404 L200,404 L214,230 L238,120 Z"
          fill="#46312A"
          stroke="#2B1D18"
          stroke-width="2.6"
          stroke-dasharray="1262 4000"
        />
        <path
          d="M263,97 L264,93 M245,66 L243,57 M217,51 L212,45 M188,45 L182,40 M146,37 L133,32 M119,52 L108,50 M93,70 L83,71 M51,98 L33,105 M46,128 L36,134 M39,163 L32,169 M22,212 L13,225 M32,245 L27,253 M35,286 L32,294 M39,331 L35,343 M62,361 L62,371 M86,381 L87,387 M119,408 L125,416 M144,410 L148,414"
          fill="none"
          stroke="#E3CBA6"
          stroke-width="1.8"
          opacity=".55"
        />
      </symbol>
      <symbol
        id="tk-sp2"
        overflow="visible"
      >
        <path
          d="M244,102 Q245,90 234,81 Q226,83 224,83 Q218,67 201,60 Q199,71 196,72 Q185,58 166,58 Q168,69 166,71 Q146,59 126,67 Q137,78 135,80 Q110,72 92,85 Q109,95 108,99 Q78,101 64,122 Q88,121 87,125 Q67,134 60,156 Q73,157 74,160 Q50,173 47,199 Q65,197 67,201 Q49,215 49,241 Q64,242 65,245 Q46,268 51,297 Q67,283 69,287 Q57,304 64,327 Q78,323 81,325 Q70,348 82,370 Q95,356 99,358 Q99,377 115,390 Q120,378 122,379 Q128,397 147,404 Q143,390 146,390 L196,370 L210,200 L236,118 Z"
          fill="#634636"
          stroke="#2B1D18"
          stroke-width="1.7"
          stroke-dasharray="829 4000"
          stroke-opacity=".9"
        />
        <path
          d="M236,87 L234,82 M207,66 L202,62 M174,62 L168,59 M137,68 L128,67 M105,85 L95,86 M77,114 L67,120 M67,148 L62,155 M55,189 L49,197 M55,231 L51,239 M55,282 L53,294 M66,316 L65,324 M83,357 L82,367 M111,381 L115,388 M140,397 L145,402"
          fill="none"
          stroke="#E3CBA6"
          stroke-width="2"
          opacity=".8"
        />
        <path
          d="M226,98 Q223,88 210,82 Q201,86 200,86 Q188,73 168,74 Q170,85 168,86 Q154,79 136,86 Q139,96 138,98 Q120,96 105,110 Q115,118 114,120 Q93,124 84,142 Q98,147 98,150 Q84,159 80,180 Q89,184 90,186 Q73,198 73,221 Q87,219 88,222 Q74,239 79,260 Q94,250 96,252 Q99,267 115,277 Q124,268 126,268 Q140,276 154,271 Q145,264 146,262 L176,232 L204,140 L228,110 Z"
          fill="#80614B"
          stroke="#2B1D18"
          stroke-width="1.5"
          stroke-dasharray="486 4000"
          stroke-opacity=".85"
        />
        <path
          d="M176,77 L170,75 M144,86 L138,86 M114,107 L108,109 M92,137 L86,141 M85,173 L82,178 M78,212 L74,219 M82,249 L80,257 M111,271 L115,276 M147,270 L153,271"
          fill="none"
          stroke="#F1DDBE"
          stroke-width="2.1"
          opacity=".9"
        />
      </symbol>
      <symbol
        id="tk-body"
        overflow="visible"
      >
        <use
          href="#tk-d0"
          fill="#E9C497"
        />
        <g clip-path="url(#tk-cb)">
          <path
            d="M200,200 L270,206 L262,292 L220,292 Z"
            fill="#F2D6AE"
          />
          <path
            d="M96,196 L206,204 C214,228 224,252 238,278 L241,372 L233,401 L222,389 C206,396 176,400 96,396 Z"
            fill="#2F3B46"
          />
          <path
            d="M96,196 L150,200 C134,250 130,320 146,398 L96,398 Z"
            fill="#222B33"
          />
          <path
            d="M238,278 C246,256 256,234 264,212 L316,212 L316,346 C302,360 282,372 262,380 L253,396 L244,372 Z"
            fill="#3E4D5A"
          />
          <path
            d="M300,250 C304,290 302,330 292,360 L316,346 L316,250 Z"
            fill="#222B33"
            opacity=".7"
          />
          <path
            d="M170,200 C190,214 230,218 258,204 L258,228 C230,238 190,234 170,218 Z"
            fill="#000"
            opacity=".18"
          />
          <path
            d="M210,209 C217,232 226,254 235,272 M260,216 C253,236 247,254 242,268 M238.6,284 L240.6,364 M224,386 C204,392 176,395 140,393"
            fill="none"
            stroke="#8C9CA8"
            stroke-width="1.3"
            stroke-dasharray="3 3"
          />
          <path
            d="M164,330 L204,325 L205,332 L165,337 Z"
            fill="#3E4D5A"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
          <path
            d="M190,327 l4,-11 l10,2.4 l-2.6,9.6 Z"
            fill="#9CC2F0"
            stroke="#2B1D18"
            stroke-width="1.6"
          />
          <path
            d="M158,350 C164,358 168,368 168,380 M168,348 C174,356 177,365 177,376"
            fill="none"
            stroke="#9CC2F0"
            stroke-width="5"
            opacity=".34"
          />
          <path
            d="M233,401 L244,372 L253,396"
            fill="#F2D6AE"
          />
          <path
            d="M253,396 L262,380 C282,372 300,360 316,346"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2"
          />
        </g>
        <path
          d="M206,204 C214,228 224,252 238,278 C246,256 256,234 264,212"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
        <path
          d="M238,278 L241,372 L233,401 M244,372 L253,396"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M222,389 C206,396 176,400 140,398"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2"
        />
        <g
          fill="#D8C9A8"
          stroke="#2B1D18"
          stroke-width="1.6"
        >
          <circle
            cx="241.4"
            cy="292"
            r="4"
          />
          <circle
            cx="242.2"
            cy="316"
            r="4"
          />
          <circle
            cx="243"
            cy="340"
            r="4"
          />
          <circle
            cx="248.4"
            cy="366"
            r="3.8"
          />
        </g>
        <path
          d="M236.6,361 l3.4,4.6"
          stroke="#2B1D18"
          stroke-width="1.6"
        />
        <use
          href="#tk-d0"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
      </symbol>
      <symbol
        id="tk-tape"
        overflow="visible"
      >
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <use
            href="#tk-d2"
            stroke="#B98F0E"
            stroke-width="17"
          />
          <use
            href="#tk-d2"
            stroke="#F4C623"
            stroke-width="14"
          />
          <use
            href="#tk-d2"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <use
            href="#tk-d2"
            stroke="#F4C623"
            stroke-width="8"
          />
          <use
            href="#tk-d2"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1.3 23.7"
          />
          <use
            href="#tk-d2"
            stroke="#F4C623"
            stroke-width="4"
          />
        </g>
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <use
            href="#tk-d3"
            stroke="#B98F0E"
            stroke-width="17"
          />
          <use
            href="#tk-d3"
            stroke="#F4C623"
            stroke-width="14"
          />
          <use
            href="#tk-d3"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <use
            href="#tk-d3"
            stroke="#F4C623"
            stroke-width="8"
          />
          <use
            href="#tk-d3"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1.3 23.7"
          />
          <use
            href="#tk-d3"
            stroke="#F4C623"
            stroke-width="4"
          />
        </g>
        <path
          d="M253,340 l18,2 l-2,18 l-18,-2 Z"
          fill="#C9D0D5"
          stroke="#2B1D18"
          stroke-width="2"
        />
        <circle
          cx="261"
          cy="350"
          r="2"
          fill="#7D878E"
        />
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <use
            href="#tk-d4"
            stroke="#B98F0E"
            stroke-width="17"
          />
          <use
            href="#tk-d4"
            stroke="#F4C623"
            stroke-width="14"
          />
          <use
            href="#tk-d4"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <use
            href="#tk-d4"
            stroke="#F4C623"
            stroke-width="8"
          />
        </g>
      </symbol>
      <symbol
        id="tk-shoulder"
        overflow="visible"
      >
        <path
          d="M173,227 C183,221 200,222 208,231 C205,241 195,248 182,249 C175,242 171,234 173,227 Z"
          fill="#2F3B46"
        />
        <path
          d="M208,231 C205,241 195,248 182,249"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M204,234 C201,241 193,245 185,246"
          fill="none"
          stroke="#8C9CA8"
          stroke-width="1.2"
          stroke-dasharray="3 3"
        />
      </symbol>
      <symbol
        id="tk-head"
        overflow="visible"
      >
        <use
          href="#tk-d1"
          fill="#E9C497"
        />
        <g clip-path="url(#tk-cf)">
          <path
            d="M344,174 C330,196 300,200 274,208 C250,216 214,222 182,206 L176,250 L360,250 Z"
            fill="#C8976A"
          />
          <path
            d="M236,104 C266,112 296,132 322,150 C300,144 272,128 244,118 Z"
            fill="#F7E1C0"
          />
          <path
            d="M160,150 C168,176 186,196 210,206 C184,204 164,184 160,150 Z"
            fill="#C8976A"
            opacity=".7"
          />
          <path
            d="M268,184 C270,170 296,158 322,156 C342,158 346,176 332,188 C316,200 292,204 278,198 C270,194 267,190 268,184 Z"
            fill="#F7E1C0"
            opacity=".7"
          />
          <path
            d="M188,98 C200,92 214,94 222,100"
            fill="none"
            stroke="#C8976A"
            stroke-width="2"
            opacity=".6"
          />
        </g>
        <use
          href="#tk-d1"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <path
          d="M262,210 l6,6 l2,-8"
          fill="#E9C497"
          stroke="#2B1D18"
          stroke-width="2"
        />
        <path
          d="M280,124 Q282,113 275,104 Q270,106 269,106 Q267,86 253,76 Q255,92 252,92 Q244,79 229,76 Q232,84 230,84 Q219,72 203,73 Q209,82 207,82 Q190,74 174,81 Q188,86 186,88 Q177,86 166,95 Q171,97 170,98 C162,112 170,124 186,126 C204,128 216,118 234,120 C250,122 260,130 272,136 C280,134 284,128 280,124 Z"
          fill="#80614B"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M277,109 L275,105 M259,85 L254,78 M236,80 L231,77 M211,76 L204,74 M184,80 L176,81"
          fill="none"
          stroke="#F1DDBE"
          stroke-width="2"
          opacity=".9"
        />
        <path
          d="M166,136 C160,118 168,106 180,107 C191,108 195,120 191,136 Z"
          fill="#E9C497"
        />
        <path
          d="M171,134 C168,120 173,113 180,113 C186,114 188,122 186,134 C182,131 175,131 171,134 Z"
          fill="#E59A8C"
        />
        <path
          d="M166,135 C160,118 168,106 180,107 C191,108 195,120 191,135"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
        <ellipse
          cx="250"
          cy="196"
          rx="10"
          ry="4.6"
          fill="#E8907E"
          opacity=".28"
        />
        <ellipse
          cx="246"
          cy="155"
          rx="15.5"
          ry="19"
          transform="rotate(-8 246 155)"
          fill="#fff"
        />
        <ellipse
          cx="293"
          cy="143"
          rx="10.5"
          ry="14.5"
          transform="rotate(-10 293 143)"
          fill="#fff"
        />
        <ellipse
          cx="335"
          cy="167"
          rx="12.5"
          ry="10.5"
          fill="#24160F"
          stroke="#2B1D18"
          stroke-width="2"
        />
        <ellipse
          cx="331"
          cy="162.5"
          rx="4.6"
          ry="2.8"
          fill="#fff"
          opacity=".85"
          transform="rotate(-18 331 162.5)"
        />
        <path
          d="M326,174 q6,3 14,0"
          fill="none"
          stroke="#5A4038"
          stroke-width="1.4"
        />
      </symbol>
      <symbol
        id="tk-iris-n"
        overflow="visible"
      >
        <circle
          r="13"
          fill="#3A2416"
        />
        <circle
          r="10.6"
          fill="#22140D"
        />
        <circle
          r="6.4"
          fill="#090504"
        />
        <path
          d="M-10.5,7 a12,12 0 0 0 20,2"
          fill="none"
          stroke="#6B4630"
          stroke-width="2"
          opacity=".85"
        />
        <circle
          cx="-5.3"
          cy="-6.4"
          r="4.8"
          fill="#fff"
        />
        <circle
          cx="5.1"
          cy="5.8"
          r="2"
          fill="#fff"
          opacity=".9"
        />
      </symbol>
      <symbol
        id="tk-iris-f"
        overflow="visible"
      >
        <circle
          r="9.6"
          fill="#3A2416"
        />
        <circle
          r="7.8"
          fill="#22140D"
        />
        <circle
          r="4.7"
          fill="#090504"
        />
        <path
          d="M-7.6,5 a9,9 0 0 0 14.6,1.6"
          fill="none"
          stroke="#6B4630"
          stroke-width="1.6"
          opacity=".85"
        />
        <circle
          cx="-3.6"
          cy="-4.8"
          r="3.5"
          fill="#fff"
        />
        <circle
          cx="3.6"
          cy="4.6"
          r="1.5"
          fill="#fff"
          opacity=".9"
        />
      </symbol>
      <symbol
        id="tk-lid-n"
        overflow="visible"
      >
        <path
          d="M-24,-70 H28 V-19 C14,-24.6 -6,-24.6 -20,-19 L-24,-19 Z"
          fill="#E9C497"
        />
        <path
          d="M-20,-19 C-6,-24.6 14,-24.6 26,-19"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.8"
        />
      </symbol>
      <symbol
        id="tk-lid-f"
        overflow="visible"
      >
        <path
          d="M-18,-56 H20 V-14 C9,-18.4 -2,-18.4 -15,-14 L-18,-14 Z"
          fill="#E9C497"
        />
        <path
          d="M-15,-14 C-4,-18.4 7,-18.4 18,-14"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.5"
        />
      </symbol>
      <symbol
        id="tk-low-n"
        overflow="visible"
      >
        <path
          d="M-24,19 C-8,14.6 10,14.6 26,19 V56 H-24 Z"
          fill="#E9C497"
        />
        <path
          d="M-18,19 C-6,15 10,15 22,19"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2"
        />
      </symbol>
      <symbol
        id="tk-low-f"
        overflow="visible"
      >
        <path
          d="M-18,14 C-6,11.6 6,11.6 18,14 V44 H-18 Z"
          fill="#E9C497"
        />
        <path
          d="M-13,14 C-5,12 5,12 13,14"
          fill="none"
          stroke="#2B1D18"
          stroke-width="1.8"
        />
      </symbol>
      <symbol
        id="tk-eyes"
        overflow="visible"
      >
        <ellipse
          cx="246"
          cy="155"
          rx="15.5"
          ry="19"
          transform="rotate(-8 246 155)"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <ellipse
          cx="293"
          cy="143"
          rx="10.5"
          ry="14.5"
          transform="rotate(-10 293 143)"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.3"
        />
      </symbol>
      <symbol
        id="tk-eyes-happy"
        overflow="visible"
      >
        <path
          d="M231,158 C236,146 254,143 261,153 M284,145 C287,137 297,136 301,142"
          fill="none"
          stroke="#2B1D18"
          stroke-width="3"
        />
      </symbol>
      <symbol
        id="tk-eyes-shut"
        overflow="visible"
      >
        <path
          d="M231,155 C238,163 254,164 261,156 M284,144 C288,150 297,150 301,145"
          fill="none"
          stroke="#2B1D18"
          stroke-width="3"
        />
      </symbol>
      <symbol
        id="tk-brow-n"
        overflow="visible"
      >
        <path
          d="M-19,4 C-13,-8 7,-11 18,-4 C17,0 12,0 8,0 C0,0 -9,2 -19,4 Z"
          fill="#46312A"
          stroke="#2B1D18"
          stroke-width="1.6"
        />
      </symbol>
      <symbol
        id="tk-brow-f"
        overflow="visible"
      >
        <path
          d="M-12.5,3.4 C-7.6,-5.4 5,-7.6 12.6,-2.4 C11.6,0.8 7.6,0.8 4.4,0.8 C-1.6,0.8 -7,2 -12.5,3.4 Z"
          fill="#46312A"
          stroke="#2B1D18"
          stroke-width="1.6"
        />
      </symbol>
      <symbol
        id="tk-m-smile"
        overflow="visible"
      >
        <path
          d="M300,189 C308,199 322,198 330,186"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
      </symbol>
      <symbol
        id="tk-m-content"
        overflow="visible"
      >
        <path
          d="M296,186 C304,201 324,200 333,181"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.8"
        />
        <path
          d="M291,182 c2.6,2 3.6,4.6 3.4,7.4"
          fill="none"
          stroke="#2B1D18"
          stroke-width="1.8"
        />
      </symbol>
      <symbol
        id="tk-m-flat"
        overflow="visible"
      >
        <path
          d="M302,189 C310,190 318,189 324,186"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
      </symbol>
      <symbol
        id="tk-m-worry"
        overflow="visible"
      >
        <path
          d="M300,192 C305,186 311,188 314,191 C318,194 322,192 327,186"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
      </symbol>
      <symbol
        id="tk-m-smirk"
        overflow="visible"
      >
        <path
          d="M303,192 C311,193 320,190 327,180"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <path
          d="M324.4,177.6 c3,0.6 4.6,2.6 4.6,5.4"
          fill="none"
          stroke="#2B1D18"
          stroke-width="1.8"
        />
      </symbol>
      <symbol
        id="tk-m-tongue"
        overflow="visible"
      >
        <path
          d="M302,186 C309,192 318,192 325,185"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <path
          d="M314.6,190.2 c-0.4,6.4 7.4,7.6 8.4,1"
          fill="#E07A76"
          stroke="#2B1D18"
          stroke-width="2"
        />
      </symbol>
      <symbol
        id="tk-m-press"
        overflow="visible"
      >
        <path
          d="M306,190 C311,188 317,188 322,189.6"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <path
          d="M304,186.6 c-1.4,1.6 -1.8,3.4 -1.2,5"
          fill="none"
          stroke="#2B1D18"
          stroke-width="1.6"
        />
      </symbol>
      <symbol
        id="tk-m-open"
        overflow="visible"
      >
        <use
          href="#tk-d5"
          fill="#7A2E2A"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <path
          d="M307,194.6 C312,191 319,191 323,194"
          fill="#E07A76"
        />
        <use
          href="#tk-d5"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
      </symbol>
      <symbol
        id="tk-m-peer"
        overflow="visible"
      >
        <ellipse
          cx="313"
          cy="190"
          rx="3.6"
          ry="4.2"
          fill="#7A2E2A"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
      </symbol>
      <symbol
        id="tk-glasses"
        overflow="visible"
      >
        <path
          d="M233,169 C226,167 220,165 214,162"
          fill="none"
          stroke="#5A3A1E"
          stroke-width="2.2"
        />
        <path
          d="M232,167 L263,167 C263,181 256,189 247.5,189 C239,189 232,181 232,167 Z"
          fill="#CFE9F5"
          fill-opacity=".18"
          stroke="#5A3A1E"
          stroke-width="2.4"
        />
        <path
          d="M286,154 L305,154 C305,165 301,171 295.5,171 C290,171 286,165 286,154 Z"
          fill="#CFE9F5"
          fill-opacity=".18"
          stroke="#5A3A1E"
          stroke-width="2.2"
        />
        <path
          d="M263,168 C270,160 279,155 286,155"
          fill="none"
          stroke="#5A3A1E"
          stroke-width="2.2"
        />
        <path
          d="M238,183 l10,-10 M290,166 l6,-6"
          stroke="#fff"
          stroke-width="1.8"
          opacity=".7"
        />
      </symbol>
      <symbol
        id="tk-ua-n"
        overflow="visible"
      >
        <use
          href="#tk-d6"
          fill="#E9C497"
        />
        <path
          d="M-12.5,0 C-13.5,16.6 -11.9,33.1 -10.5,46 A10.5,10.5 0 0 0 -2.1,56.3 C-5.2,27.6 -6.9,13.8 -5,-11.2 A12.5,12.5 0 0 0 -12.5,0 Z"
          fill="#C8976A"
        />
        <use
          href="#tk-d6"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
      </symbol>
      <symbol
        id="tk-fa-n"
        overflow="visible"
      >
        <path
          d="M-10.5,0 C-10.5,15.1 -9.6,29.4 -9,44 L9,44 C9.6,29.4 10.5,15.1 10.5,0 A10.5,10.5 0 0 0 -10.5,0 Z"
          fill="#E9C497"
        />
        <path
          d="M-10.5,0 C-10.5,15.1 -9.6,29.4 -9,44 L-2.2,44 C-4,27.7 -5.2,12.6 -4.7,0 Z"
          fill="#C8976A"
        />
        <path
          d="M-10.5,0 C-10.5,15.1 -9.6,29.4 -9,44 M9,44 C9.6,29.4 10.5,15.1 10.5,0"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
        <path
          d="M-9.5,41 l3,5 l2.6,-3.6 l2.4,4.6 l2.6,-4 l2.4,4.2 l2.2,-3.4 l2.8,3.6"
          fill="none"
          stroke="#C8976A"
          stroke-width="1.4"
        />
      </symbol>
      <symbol
        id="tk-ua-f"
        overflow="visible"
      >
        <use
          href="#tk-d7"
          fill="#C8976A"
        />
        <path
          d="M-11.5,0 C-12.5,15.8 -11.2,31.7 -9.8,44 A9.8,9.8 0 0 0 -2,53.6 C-4.9,26.4 -6.3,13.2 -4.6,-10.3 A11.5,11.5 0 0 0 -11.5,0 Z"
          fill="#A87A52"
        />
        <use
          href="#tk-d7"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
      </symbol>
      <symbol
        id="tk-fa-f"
        overflow="visible"
      >
        <path
          d="M-9.8,0 C-9.8,14.4 -9,28 -8.4,42 L8.4,42 C9,28 9.8,14.4 9.8,0 A9.8,9.8 0 0 0 -9.8,0 Z"
          fill="#C8976A"
        />
        <path
          d="M-9.8,0 C-9.8,14.4 -9,28 -8.4,42 L-2.1,42 C-3.8,26.4 -4.9,12 -4.4,0 Z"
          fill="#A87A52"
        />
        <path
          d="M-9.8,0 C-9.8,14.4 -9,28 -8.4,42 M8.4,42 C9,28 9.8,14.4 9.8,0"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
        <path
          d="M-8.9,39 l3,5 l2.6,-3.6 l2.4,4.6 l2.6,-4 l2.4,4.2 l2.2,-3.4 l2.8,3.6"
          fill="none"
          stroke="#A87A52"
          stroke-width="1.4"
        />
      </symbol>
      <symbol
        id="tk-pw-n-open"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d8"
            fill="#7E4C3F"
          />
          <use
            href="#tk-d9"
            fill="none"
            stroke="#A8705F"
            stroke-width="2"
          />
          <use
            href="#tk-d10"
            fill="none"
            stroke="#5C352C"
            stroke-width="1.5"
          />
          <g fill="#9CC2F0">
            <ellipse
              cx="-5.6"
              cy="18"
              rx="2.6"
              ry="2"
              opacity=".85"
            />
            <ellipse
              cx="0.8"
              cy="20"
              rx="2.6"
              ry="2"
              opacity=".85"
            />
            <ellipse
              cx="6.6"
              cy="18.4"
              rx="2.6"
              ry="2"
              opacity=".85"
            />
            <ellipse
              cx="11.4"
              cy="7.6"
              rx="1.8"
              ry="1.6"
              opacity=".85"
            />
          </g>
          <use
            href="#tk-d8"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-n-grip"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d11"
            fill="#7E4C3F"
          />
          <use
            href="#tk-d12"
            fill="none"
            stroke="#A8705F"
            stroke-width="2"
          />
          <use
            href="#tk-d13"
            fill="none"
            stroke="#5C352C"
            stroke-width="1.5"
          />
          <use
            href="#tk-d14"
            fill="none"
            stroke="#5C352C"
            stroke-width="1.6"
          />
          <g fill="#9CC2F0">
            <ellipse
              cx="8.6"
              cy="13.4"
              rx="2.2"
              ry="1.8"
              opacity=".85"
            />
            <ellipse
              cx="8"
              cy="18.6"
              rx="2.2"
              ry="1.8"
              opacity=".85"
            />
            <ellipse
              cx="-2"
              cy="22"
              rx="2.4"
              ry="1.6"
              opacity=".85"
            />
          </g>
          <use
            href="#tk-d11"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-n-pinch"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d15"
            fill="#7E4C3F"
          />
          <use
            href="#tk-d16"
            fill="none"
            stroke="#A8705F"
            stroke-width="2"
          />
          <use
            href="#tk-d17"
            fill="none"
            stroke="#5C352C"
            stroke-width="1.5"
          />
          <g fill="#9CC2F0">
            <ellipse
              cx="6.4"
              cy="24.6"
              rx="2"
              ry="1.6"
              opacity=".85"
            />
            <ellipse
              cx="10"
              cy="16"
              rx="1.8"
              ry="1.6"
              opacity=".85"
            />
            <ellipse
              cx="-5"
              cy="16.6"
              rx="2.2"
              ry="1.6"
              opacity=".85"
            />
          </g>
          <use
            href="#tk-d15"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-n-spread"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d18"
            fill="#7E4C3F"
          />
          <ellipse
            cx="0.6"
            cy="9.6"
            rx="5.4"
            ry="4.2"
            fill="#A8705F"
            opacity=".75"
          />
          <g fill="#9CC2F0">
            <ellipse
              cx="-13.4"
              cy="15.4"
              rx="2"
              ry="1.6"
              opacity=".85"
            />
            <ellipse
              cx="-5"
              cy="21.4"
              rx="2"
              ry="1.6"
              opacity=".85"
            />
            <ellipse
              cx="3.4"
              cy="21.8"
              rx="2"
              ry="1.6"
              opacity=".85"
            />
            <ellipse
              cx="11"
              cy="17.4"
              rx="2"
              ry="1.6"
              opacity=".85"
            />
          </g>
          <use
            href="#tk-d18"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-n-chalk"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <path
            d="M-1,14 L10.4,16.4 L7.6,33.4 L-3.4,31.2 Z"
            fill="#9CC2F0"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
          <path
            d="M7.6,33.4 L-3.4,31.2"
            stroke="#5F8FCB"
            stroke-width="2.4"
          />
          <path
            d="M9.4,18 L7,31"
            stroke="#fff"
            stroke-width="1.4"
            opacity=".55"
          />
          <use
            href="#tk-d11"
            fill="#7E4C3F"
          />
          <use
            href="#tk-d12"
            fill="none"
            stroke="#A8705F"
            stroke-width="2"
          />
          <use
            href="#tk-d13"
            fill="none"
            stroke="#5C352C"
            stroke-width="1.5"
          />
          <use
            href="#tk-d14"
            fill="none"
            stroke="#5C352C"
            stroke-width="1.6"
          />
          <g fill="#9CC2F0">
            <ellipse
              cx="8.6"
              cy="13.4"
              rx="2.2"
              ry="1.8"
              opacity=".85"
            />
            <ellipse
              cx="8"
              cy="18.6"
              rx="2.2"
              ry="1.8"
              opacity=".85"
            />
            <ellipse
              cx="-2"
              cy="22"
              rx="2.4"
              ry="1.6"
              opacity=".85"
            />
          </g>
          <use
            href="#tk-d11"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-f-open"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d8"
            fill="#5C352C"
          />
          <use
            href="#tk-d9"
            fill="none"
            stroke="#7E4C3F"
            stroke-width="2"
          />
          <use
            href="#tk-d10"
            fill="none"
            stroke="#4a2a22"
            stroke-width="1.5"
          />
          <use
            href="#tk-d8"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-f-grip"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d11"
            fill="#5C352C"
          />
          <use
            href="#tk-d12"
            fill="none"
            stroke="#7E4C3F"
            stroke-width="2"
          />
          <use
            href="#tk-d13"
            fill="none"
            stroke="#4a2a22"
            stroke-width="1.5"
          />
          <use
            href="#tk-d14"
            fill="none"
            stroke="#4a2a22"
            stroke-width="1.6"
          />
          <use
            href="#tk-d11"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-f-spread"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d18"
            fill="#5C352C"
          />
          <ellipse
            cx="0.6"
            cy="9.6"
            rx="5.4"
            ry="4.2"
            fill="#7E4C3F"
            opacity=".75"
          />
          <use
            href="#tk-d18"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-pw-f-pinch"
        overflow="visible"
      >
        <g transform="scale(1.2)">
          <use
            href="#tk-d15"
            fill="#5C352C"
          />
          <use
            href="#tk-d16"
            fill="none"
            stroke="#7E4C3F"
            stroke-width="2"
          />
          <use
            href="#tk-d17"
            fill="none"
            stroke="#4a2a22"
            stroke-width="1.5"
          />
          <use
            href="#tk-d15"
            fill="none"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
        </g>
      </symbol>
      <symbol
        id="tk-foot-n"
        overflow="visible"
      >
        <path
          d="M204,388 C218,378 250,380 262,390 C270,400 256,408 236,408 C216,408 200,404 200,396 Z"
          fill="#7E4C3F"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
        <path
          d="M244,392 C246,398 246,402 244,406 M232,392 C234,398 234,402 232,406"
          fill="none"
          stroke="#5C352C"
          stroke-width="1.8"
        />
        <path
          d="M212,388 C224,384 242,384 254,388"
          fill="none"
          stroke="#A8705F"
          stroke-width="2"
          opacity=".8"
        />
      </symbol>
      <symbol
        id="tk-foot-f"
        overflow="visible"
      >
        <path
          d="M132,386 C144,378 168,380 176,388 C182,398 168,404 152,404 C136,404 128,396 132,386 Z"
          fill="#5C352C"
          stroke="#2B1D18"
          stroke-width="2.4"
        />
        <path
          d="M160,388 c1,5 1,9 0,13"
          fill="none"
          stroke="#4a2a22"
          stroke-width="1.6"
        />
      </symbol>
      <symbol
        id="tk-ball-back"
        overflow="visible"
      >
        <ellipse
          cx="192"
          cy="300"
          rx="60"
          ry="56"
          fill="#634636"
        />
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <use
            href="#tk-d19"
            stroke="#B98F0E"
            stroke-width="15"
          />
          <use
            href="#tk-d19"
            stroke="#F4C623"
            stroke-width="12"
          />
          <use
            href="#tk-d19"
            stroke="#2B1D18"
            stroke-width="12"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <use
            href="#tk-d19"
            stroke="#F4C623"
            stroke-width="6"
          />
          <use
            href="#tk-d19"
            stroke="#2B1D18"
            stroke-width="12"
            stroke-dasharray="1.3 23.7"
          />
          <use
            href="#tk-d19"
            stroke="#F4C623"
            stroke-width="2"
          />
        </g>
        <path
          d="M98,393 l13,0.6 l-0.6,13 l-13,-0.6 Z"
          fill="#C9D0D5"
          stroke="#2B1D18"
          stroke-width="1.8"
        />
        <path
          d="M270,329 Q279,327 282,320 Q275,315 275,313 Q292,304 293,292 Q278,299 276,297 Q288,287 287,276 Q275,283 273,281 Q283,269 279,259 Q269,267 267,265 Q276,243 268,231 Q261,253 257,252 Q260,230 250,221 Q248,240 245,240 Q245,219 234,213 Q234,231 230,231 Q225,203 211,198 Q218,224 214,225 Q204,204 190,202 Q199,221 196,223 Q184,208 171,209 Q180,222 178,224 Q154,202 138,207 Q165,224 161,228 Q142,216 129,222 Q147,232 145,236 Q127,229 116,237 Q133,243 132,246 Q102,241 92,252 Q121,254 121,259 Q97,262 90,274 Q112,270 113,274 Q95,281 93,293 Q108,287 109,290 Q84,302 83,317 Q106,302 108,306 Q93,322 96,336 Q109,320 112,322 Q101,339 107,350 Q116,336 119,338 Q111,362 120,374 Q125,349 129,351 Q126,369 136,378 Q139,362 142,362 Q143,373 152,379 Q155,370 157,370 Q163,386 175,390 Q172,376 174,375 Q179,385 189,386 Q190,378 191,377 Q196,383 205,383 Q209,376 209,375 Q218,382 229,379 Q225,372 226,371 L210,337 L186,340 L164,331 L150,313 L149,291 L160,272 L181,261 L205,261 L225,273 L235,293 L233,315 Z"
          fill="#46312A"
          stroke="#2B1D18"
          stroke-width="2.6"
          stroke-dasharray="1287 4000"
        />
        <path
          d="M287,298 L291,293 M283,282 L286,277 M276,266 L278,261 M268,243 L267,234 M252,231 L250,224 M237,222 L235,215 M217,210 L212,201 M198,210 L192,205 M179,214 L173,211 M152,213 L141,209 M140,225 L132,223 M126,237 L119,237 M106,250 L95,252 M101,269 L93,273 M99,287 L94,292 M92,307 L86,315 M100,326 L98,334 M109,341 L107,348 M119,361 L120,371 M134,369 L136,376 M170,383 L174,388"
          fill="none"
          stroke="#E3CBA6"
          stroke-width="1.8"
          opacity=".55"
        />
      </symbol>
      <symbol
        id="tk-ball-face"
        overflow="visible"
      >
        <path
          d="M252,314 Q259,310 260,303 Q254,300 254,299 Q265,289 263,279 Q253,286 252,284 Q258,274 254,265 Q247,272 245,271 Q249,254 240,245 Q238,260 235,259 Q234,241 224,235 Q225,250 223,250 Q216,230 203,226 Q211,244 208,245 Q199,230 187,229 Q194,242 192,243 Q178,226 165,228 Q178,243 176,245 Q157,233 144,239 Q163,248 161,251 Q135,242 123,251 Q150,256 148,260 Q131,258 124,267 Q139,269 138,271 Q114,275 108,288 Q131,281 132,285 Q115,294 114,307 Q129,297 130,300 Q112,317 114,330 Q129,312 132,314 Q122,329 126,340 Q135,327 138,328 Q132,349 140,358 Q144,339 148,340 Q149,356 159,362 Q158,349 160,349 Q165,365 177,369 Q173,355 175,355 Q180,363 190,365 Q190,358 191,357 Q197,363 207,362 Q206,356 207,355 L193,305 L190,305 L188,304 L186,301 L186,299 L188,296 L190,295 L194,295 L196,296 L198,298 L198,301 Z"
          fill="#634636"
          stroke="#2B1D18"
          stroke-width="1.7"
          stroke-dasharray="887 4000"
          stroke-opacity=".9"
        />
        <path
          d="M260,285 L262,280 M253,270 L254,266 M242,253 L240,247 M228,243 L225,237 M210,234 L204,228 M193,234 L188,231 M174,233 L167,230 M155,241 L147,240 M136,251 L127,251 M132,265 L126,267 M118,282 L111,287 M120,299 L115,305 M120,320 L116,328 M128,332 L127,338 M140,348 L140,356 M155,355 L158,361 M172,363 L176,368"
          fill="none"
          stroke="#E3CBA6"
          stroke-width="2"
          opacity=".8"
        />
        <path
          d="M214,316 C236,308 262,316 276,334 C268,356 250,372 228,380 C210,366 204,336 214,316 Z"
          fill="#222B33"
        />
        <path
          d="M226,322 C244,318 260,324 268,334"
          fill="none"
          stroke="#8C9CA8"
          stroke-width="1.3"
          stroke-dasharray="3 3"
        />
        <path
          d="M240,318 C258,320 276,326 283,339 C290,355 282,373 266,383 C254,390 241,391 233,389 C227,375 221,359 215,345 C222,332 230,322 240,318 Z"
          fill="#E9C497"
        />
        <path
          d="M283,339 C290,355 282,373 266,383 C254,390 241,391 233,389 C254,384 278,368 283,339 Z"
          fill="#C8976A"
        />
        <path
          d="M240,318 C258,320 276,326 283,339 C290,355 282,373 266,383 C254,390 241,391 233,389"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.6"
        />
        <path
          d="M262,327 C268,320 279,322 282,331 C276,335 267,334 262,327 Z"
          fill="#E9C497"
          stroke="#2B1D18"
          stroke-width="2"
        />
        <path
          d="M266,328 C270,324 276,325 278,330 C274,332 269,331 266,328 Z"
          fill="#E59A8C"
        />
        <ellipse
          cx="250"
          cy="346"
          rx="6.4"
          ry="7.4"
          fill="#fff"
        />
        <path
          d="M240,334 C244,330 252,329 257,332"
          fill="none"
          stroke="#46312A"
          stroke-width="2.4"
        />
        <path
          d="M266,364 C270,368 273,370 275,369"
          fill="none"
          stroke="#C8976A"
          stroke-width="1.6"
        />
        <ellipse
          cx="281"
          cy="375"
          rx="8.4"
          ry="6.8"
          fill="#24160F"
          stroke="#2B1D18"
          stroke-width="2"
          transform="rotate(35 281 375)"
        />
        <ellipse
          cx="278"
          cy="371.6"
          rx="3"
          ry="1.8"
          fill="#fff"
          opacity=".85"
          transform="rotate(20 278 371.6)"
        />
        <path
          d="M246,383 C250,376 260,375 264,381 C267,387 261,393 254,393 C249,393 245,388 246,383 Z"
          fill="#7E4C3F"
          stroke="#2B1D18"
          stroke-width="2"
        />
        <path
          d="M252,382 c0.6,3 0.6,5.6 0,8 M257.6,381.6 c0.6,3 0.6,5.6 0,8"
          fill="none"
          stroke="#5C352C"
          stroke-width="1.3"
        />
      </symbol>
      <symbol
        id="tk-ball-front"
        overflow="visible"
      >
        <path
          d="M224,278 Q226,271 221,266 Q217,271 216,270 Q213,258 204,254 Q206,265 205,265 Q198,254 189,253 Q194,262 192,263 Q181,251 170,253 Q182,263 180,265 Q162,255 151,260 Q171,267 169,270 Q155,267 147,274 Q161,276 160,278 Q144,280 140,289 Q154,285 154,288 Q138,296 137,306 Q151,297 152,299 Q144,306 146,315 Q153,309 154,310 Q151,317 155,324 Q158,320 159,321 L175,310 L173,305 L172,299 L173,294 L176,289 L181,285 L186,282 L192,282 L198,283 L204,285 L208,289 Z"
          fill="#80614B"
          stroke="#2B1D18"
          stroke-width="1.5"
          stroke-dasharray="345 4000"
          stroke-opacity=".85"
        />
        <path
          d="M208,259 L205,256 M194,257 L190,254 M178,256 L172,254 M161,262 L153,261 M155,273 L149,274 M147,285 L142,288 M143,300 L139,305"
          fill="none"
          stroke="#F1DDBE"
          stroke-width="2.1"
          opacity=".9"
        />
      </symbol>
      <symbol
        id="tk-ball-iris"
        overflow="visible"
      >
        <circle
          cx="1"
          cy="1.4"
          r="5"
          fill="#22140D"
        />
        <circle
          cx="1"
          cy="1.4"
          r="2.6"
          fill="#090504"
        />
        <circle
          cx="-1"
          cy="-0.6"
          r="1.8"
          fill="#fff"
        />
      </symbol>
      <symbol
        id="tk-ball-lid"
        overflow="visible"
      >
        <path
          d="M-10,-30 H10 V6.6 C4,9.4 -4,9.4 -10,6.6 Z"
          fill="#E9C497"
        />
        <path
          d="M-6.6,6.8 C-3,9.4 3,9.4 6.6,6.8"
          fill="none"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
      </symbol>
      <symbol
        id="tk-p-scan"
        overflow="visible"
      >
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <use
            href="#tk-d20"
            stroke="#B98F0E"
            stroke-width="17"
          />
          <use
            href="#tk-d20"
            stroke="#F4C623"
            stroke-width="14"
          />
          <use
            href="#tk-d20"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <use
            href="#tk-d20"
            stroke="#F4C623"
            stroke-width="8"
          />
          <use
            href="#tk-d20"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1.3 23.7"
          />
          <use
            href="#tk-d20"
            stroke="#F4C623"
            stroke-width="4"
          />
        </g>
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <use
            href="#tk-d21"
            stroke="#B98F0E"
            stroke-width="17"
          />
          <use
            href="#tk-d21"
            stroke="#F4C623"
            stroke-width="14"
          />
          <use
            href="#tk-d21"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <use
            href="#tk-d21"
            stroke="#F4C623"
            stroke-width="8"
          />
          <use
            href="#tk-d21"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1.3 23.7"
          />
          <use
            href="#tk-d21"
            stroke="#F4C623"
            stroke-width="4"
          />
        </g>
        <path
          d="M361,316 l14,1 l-1,13 l-14,-1 Z"
          fill="#C9D0D5"
          stroke="#2B1D18"
          stroke-width="2"
        />
      </symbol>
      <symbol
        id="tk-p-clean"
        overflow="visible"
      >
        <g
          fill="none"
          stroke-linecap="butt"
        >
          <path
            d="M234,272 L352,258"
            stroke="#B98F0E"
            stroke-width="17"
          />
          <path
            d="M234,272 L352,258"
            stroke="#F4C623"
            stroke-width="14"
          />
          <path
            d="M234,272 L352,258"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1 4"
            opacity=".8"
          />
          <path
            d="M234,272 L352,258"
            stroke="#F4C623"
            stroke-width="8"
          />
          <path
            d="M234,272 L352,258"
            stroke="#2B1D18"
            stroke-width="14"
            stroke-dasharray="1.3 23.7"
          />
          <path
            d="M234,272 L352,258"
            stroke="#F4C623"
            stroke-width="4"
          />
        </g>
        <path
          d="M352,250 l8,-1 l1.6,15 l-8,1 Z"
          fill="#C9D0D5"
          stroke="#2B1D18"
          stroke-width="1.8"
        />
      </symbol>
      <symbol
        id="tk-p-seam"
        overflow="visible"
      >
        <path
          d="M300,286 L346,280 L352,392 L306,396 Z"
          fill="#8E99A3"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M306,286 L308,392 M315,286 L317,392 M324,286 L326,392 M333,286 L335,392 M342,286 L344,392"
          stroke="#6F7A84"
          stroke-width="1.1"
          opacity=".7"
        />
        <path
          d="M362,276 L414,282 L412,388 L366,390 Z"
          fill="#A3AEB7"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M368,282 L370,388 M377,282 L379,388 M386,282 L388,388 M395,282 L397,388 M404,282 L406,388"
          stroke="#6F7A84"
          stroke-width="1.1"
          opacity=".7"
        />
        <path
          d="M346,280 L352,392"
          stroke="#6F7A84"
          stroke-width="3"
        />
        <path
          d="M340,300 l-10,0 M340,322 l-10,0 M340,344 l-10,0 M340,366 l-10,0 M370,298 l10,0 M371,320 l10,0 M371,342 l10,0 M372,364 l10,0"
          stroke="#F4F7F2"
          stroke-width="2.2"
          stroke-dasharray="4 3"
        />
        <path
          d="M349,326 l14,16 M363,326 l-14,16"
          stroke="#F4F7F2"
          stroke-width="4.4"
        />
        <g transform="translate(305 290) rotate(-130)">
          <path
            d="M0,0 L-16,0"
            stroke="#7D878E"
            stroke-width="2.6"
          />
          <path
            d="M0,0 L-16,0"
            stroke="#C9D0D5"
            stroke-width="1"
          />
          <circle
            r="4.6"
            fill="#EEF1EC"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
        </g>
        <g transform="translate(410 286) rotate(-50)">
          <path
            d="M0,0 L-16,0"
            stroke="#7D878E"
            stroke-width="2.6"
          />
          <path
            d="M0,0 L-16,0"
            stroke="#C9D0D5"
            stroke-width="1"
          />
          <circle
            r="4.6"
            fill="#EEF1EC"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
        </g>
        <g transform="translate(338 300) rotate(-128)">
          <path
            d="M0,0 L-34,0"
            stroke="#7D878E"
            stroke-width="3.2"
          />
          <path
            d="M0,0 L-34,0"
            stroke="#C9D0D5"
            stroke-width="1.3"
          />
          <circle
            r="7.4"
            fill="#E5483E"
            stroke="#2B1D18"
            stroke-width="2.2"
          />
          <circle
            cx="-2"
            cy="-2.4"
            r="2"
            fill="#fff"
            opacity=".85"
          />
        </g>
      </symbol>
      <symbol
        id="tk-p-strip"
        overflow="visible"
      >
        <path
          d="M300,326 L406,314 L408,342 L302,354 Z"
          fill="#8E99A3"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M296,320 C318,314 340,312 356,312 L404,307 L406,318 L300,330 Z"
          fill="#A3AEB7"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M360,327 L400,322"
          stroke="#C8372D"
          stroke-width="2.6"
          stroke-dasharray="8 5"
        />
        <g fill="#6F7A84">
          <circle
            cx="312"
            cy="338"
            r="1.4"
          />
          <circle
            cx="325"
            cy="336.6"
            r="1.4"
          />
          <circle
            cx="338"
            cy="335"
            r="1.4"
          />
          <circle
            cx="351"
            cy="333.6"
            r="1.4"
          />
        </g>
        <path
          d="M358,327 C350,300 352,262 344,216"
          fill="none"
          stroke="#C8372D"
          stroke-width="2.4"
        />
        <g transform="translate(404 311) rotate(-40)">
          <path
            d="M0,0 L-16,0"
            stroke="#7D878E"
            stroke-width="2.6"
          />
          <path
            d="M0,0 L-16,0"
            stroke="#C9D0D5"
            stroke-width="1"
          />
          <circle
            r="4.6"
            fill="#EEF1EC"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
        </g>
      </symbol>
      <symbol
        id="tk-p-takein"
        overflow="visible"
      >
        <path
          d="M300,232 L404,226 L410,394 L306,398 Z"
          fill="#8E99A3"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M306,232 L308,396 M316,232 L318,396 M326,232 L328,396 M336,232 L338,396 M346,232 L348,396 M356,232 L358,396 M366,232 L368,396 M376,232 L378,396 M386,232 L388,396 M396,232 L398,396"
          stroke="#6F7A84"
          stroke-width="1.1"
          opacity=".7"
        />
        <path
          d="M306,232 L404,226 L405,240 L307,246 Z"
          fill="#A3AEB7"
          opacity=".6"
        />
        <path
          d="M386,240 C366,280 366,330 384,386"
          fill="none"
          stroke="#9CC2F0"
          stroke-width="3.4"
          stroke-dasharray="7 6"
        />
        <path
          d="M402,286 l-20,4 m7,-9 l-7,9 l9,6 M404,330 l-20,2 m7,-9 l-7,9 l9,6"
          fill="none"
          stroke="#9CC2F0"
          stroke-width="3.2"
        />
        <path
          d="M300,306 C304,298 309,292 314,290"
          fill="none"
          stroke="#9CC2F0"
          stroke-width="3"
        />
        <g transform="translate(306 236) rotate(-130)">
          <path
            d="M0,0 L-16,0"
            stroke="#7D878E"
            stroke-width="2.6"
          />
          <path
            d="M0,0 L-16,0"
            stroke="#C9D0D5"
            stroke-width="1"
          />
          <circle
            r="4.6"
            fill="#EEF1EC"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
        </g>
        <g transform="translate(400 230) rotate(-50)">
          <path
            d="M0,0 L-16,0"
            stroke="#7D878E"
            stroke-width="2.6"
          />
          <path
            d="M0,0 L-16,0"
            stroke="#C9D0D5"
            stroke-width="1"
          />
          <circle
            r="4.6"
            fill="#EEF1EC"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
        </g>
      </symbol>
      <symbol
        id="tk-p-fold"
        overflow="visible"
      >
        <ellipse
          cx="356"
          cy="400"
          rx="58"
          ry="6"
          fill="#000"
          opacity=".14"
        />
        <path
          d="M300,372 L408,366 L412,398 L298,400 Z"
          fill="#6F7A84"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M302,350 L404,340 L408,368 L300,374 Z"
          fill="#8E99A3"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M312,356 L398,348 M311,364 L400,357"
          stroke="#6F7A84"
          stroke-width="1.2"
          opacity=".6"
        />
        <path
          d="M330,346 L404,340 L360,380 Z"
          fill="#1d252b"
          opacity=".55"
        />
        <path
          d="M330,346 L404,340 L392,318 Z"
          fill="#C4CBD1"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M334,345 L392,322"
          stroke="#fff"
          stroke-width="1.4"
          opacity=".55"
        />
        <g transform="translate(404 344) rotate(-40)">
          <path
            d="M0,0 L-16,0"
            stroke="#7D878E"
            stroke-width="2.6"
          />
          <path
            d="M0,0 L-16,0"
            stroke="#C9D0D5"
            stroke-width="1"
          />
          <circle
            r="4.6"
            fill="#EEF1EC"
            stroke="#2B1D18"
            stroke-width="1.8"
          />
        </g>
      </symbol>
      <symbol
        id="tk-p-spool"
        overflow="visible"
      >
        <ellipse
          cx="336"
          cy="404"
          rx="40"
          ry="8"
          fill="#000"
          opacity=".16"
        />
        <path
          d="M304,350 h64 v48 h-64 Z"
          fill="#C4521A"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M304,357 h64 M304,364 h64 M304,371 h64 M304,378 h64 M304,385 h64 M304,392 h64"
          stroke="#9A3E12"
          stroke-width="1.2"
        />
        <path
          d="M352,350 v48"
          stroke="#fff"
          stroke-width="6"
          opacity=".14"
        />
        <path
          d="M296,343 h80 v8 h-80 Z M296,396 h80 v8 h-80 Z"
          fill="#D8B27E"
          stroke="#2B1D18"
          stroke-width="2.2"
        />
        <path
          d="M298,348 h76 M298,401 h76"
          stroke="#B48A55"
          stroke-width="1.4"
        />
        <path
          d="M304,368 C292,374 280,384 270,388 C266,389 262,389 259,387"
          fill="none"
          stroke="#C4521A"
          stroke-width="2"
        />
        <g transform="translate(382 397) scale(.84)">
          <path
            d="M0,0 C0,-9 6,-12 12,-12 C18,-12 22,-8 22,0 M18,0 C18,-9 24,-12 30,-12 C36,-12 40,-8 40,0"
            fill="#CFE9F5"
            fill-opacity=".25"
            stroke="#5A3A1E"
            stroke-width="2.4"
          />
          <path
            d="M-2,0 L42,0"
            stroke="#5A3A1E"
            stroke-width="2.4"
          />
          <path
            d="M5,-6 l5,-4"
            stroke="#fff"
            stroke-width="1.4"
            opacity=".7"
          />
        </g>
      </symbol>
    </defs>
  </svg>
</template>
