import React from "react";

export default function Arrow({back=false}) {
  return <svg aria-hidden="true" width="27" height="18" viewBox="0 0 27 18" fill="none" style={{transform:back?"rotate(180deg)":undefined}}>
    <path d="M1 9H25M18 2L25 9L18 16" stroke="currentColor" strokeWidth="1.4" />
  </svg>;
}
