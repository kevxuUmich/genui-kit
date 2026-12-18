import type { ReactElement, RefObject } from "react";
import { SymbolIcon } from "./Symbol";
import type { Profile } from "./use-workspace";

export function Avatar({ name }: { name: Profile["profile"] }): ReactElement {
  const initials = name.split(/\s+/u).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
  return <span className="avatar" aria-hidden="true">{initials || <SymbolIcon name="profile" />}</span>;
}

export function Settings({ dialog, profile, setProfile, theme, setTheme }: Profile & { dialog: RefObject<HTMLDialogElement | null> }): ReactElement {
  return (
    <dialog className="sheet" ref={dialog} aria-labelledby="settings-title">
      <div className="sheet-heading">
        <h2 id="settings-title">Settings</h2>
        <button className="icon-btn" type="button" aria-label="Close settings" onClick={() => { dialog.current?.close(); }}><SymbolIcon name="close" /></button>
      </div>
      {profile ? (
        <div className="profile-row">
          <Avatar name={profile} />
          <strong>{profile}</strong>
          <button type="button" className="btn" data-kind="primary" onClick={() => { setProfile(""); }}>Sign out</button>
        </div>
      ) : (
        <form className="profile-row" onSubmit={(event) => {
          event.preventDefault();
          const name = new FormData(event.currentTarget).get("displayName");
          if (typeof name === "string") setProfile(name.trim());
        }}>
          <input aria-label="Display name" name="displayName" placeholder="Display name" autoComplete="off" required pattern=".*\S.*" maxLength={32} />
          <button type="submit" className="btn" data-kind="primary">Sign in</button>
        </form>
      )}
      <p>This demo profile is saved only in this browser. It doesn’t connect to an external account.</p>
      <label className="appearance">Appearance
        <select value={theme} onChange={(event) => {
          const value = event.target.value;
          if (value === "System" || value === "Light" || value === "Dark") setTheme(value);
        }}>
          <option>System</option>
          <option>Light</option>
          <option>Dark</option>
        </select>
      </label>
    </dialog>
  );
}
