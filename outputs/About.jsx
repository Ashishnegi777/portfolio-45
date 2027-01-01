import React from "react";
import Arrow from "./Arrow.jsx";
import photo from "./about/photo.webp";
import upper from "./about/upper.svg";
import lower from "./about/lower.svg";
import "./about.css";

const skillsList = [
  "JavaScript, C/C++, Java, Python",
  "Web Development, UI/UX",
  "VS Code, Postman, Git, GitHub,",
  "Figma, Photoshop, After Effects",
  "Codex, Antigravity",
];

export default function About({ skills }) {
  const home = location.protocol === "file:" ? "#" : "./";
  return (
    <main className="profile" aria-label="About Ashish Negi">
      <a className="back profile-back" href={home} aria-label="Back to home">
        <Arrow back /> Back
      </a>
      <div className={skills ? "profile-layout showing-skills" : "profile-layout"}>
        <nav className="profile-menu" aria-label="Profile">
          <a href="#about" aria-current={!skills ? "page" : undefined}>About</a>
          <a href="#skills" aria-current={skills ? "page" : undefined}>Skills</a>
          <img className="upper" src={upper} alt="" />
          <img className="lower" src={lower} alt="" />
        </nav>
        <div className="profile-content" aria-live="polite" aria-atomic="true">
          {skills ? (
            <ul aria-label="Skills">
              {skillsList.map(row => <li key={row}>{row}</li>)}
            </ul>
          ) : (
            <p>
              <span>A software engineer, currently doing my MCA. </span>
              <span>Before code, there was art it taught me to actually look at things. </span>
              <span>Then science, which taught me to question what I was looking at. </span>
              <span>Technology gave me a way to act on both, and that's mostly what I do </span>
              <span>now: build.</span>
            </p>
          )}
        </div>
        <a className="profile-photo" href={home} aria-label="Ashish Negi — Home">
          <img src={photo} alt="Ashish Negi" />
        </a>
      </div>
    </main>
  );
}
