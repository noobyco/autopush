import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { petNames, pets, type PetName } from "./pet-bodies";
import { PetPreview } from "./pets";
import "./lab-settings.css";

// Experimental features. They are off until the user turns them on, and their
// settings stay on this computer.
type Lab = { pets: boolean; pet: PetName };
const defaults: Lab = { pets: false, pet: "cat" };
const key = "autopush.lab";

function read(): Lab {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      pets: saved.pets === true,
      pet: petNames.includes(saved.pet) ? saved.pet : defaults.pet,
    };
  } catch {
    return defaults;
  }
}

export function useLab() {
  const [values, set] = useState(read);
  function change(patch: Partial<Lab>) {
    const next = { ...values, ...patch };
    localStorage.setItem(key, JSON.stringify(next));
    set(next);
  }
  return { values, change };
}

export function LabSettings({ values, change }: ReturnType<typeof useLab>) {
  const [pointed, setPointed] = useState<PetName>();
  return (
    <>
      <p className="lab-intro">
        Try features that are still in progress. They may change or go away.
      </p>
      <div className="pref-row">
        <div>
          <strong>Pets</strong>
          <p>
            A small friend walks along the bottom of the window. Move the
            pointer over it to pet it.
          </p>
        </div>
        <Switch
          aria-label="Pets"
          checked={values.pets}
          onCheckedChange={(on) => change({ pets: on })}
        />
      </div>
      <h2 id="pet-list">Choose your pet</h2>
      <div className="pet-grid" role="group" aria-labelledby="pet-list">
        {petNames.map((name) => {
          const selected = values.pet === name;
          return (
            <Button
              key={name}
              variant="ghost"
              className="pet-tile"
              aria-pressed={selected}
              onClick={() => change({ pet: name, pets: true })}
              onPointerEnter={() => setPointed(name)}
              onPointerLeave={() => setPointed(undefined)}
              onFocus={() => setPointed(name)}
              onBlur={() => setPointed(undefined)}
            >
              <PetPreview
                name={name}
                active={pointed ? pointed === name : selected}
              />
              <span className="pet-tile-text">
                <strong>
                  {pets[name].name}
                  {selected && <Check />}
                </strong>
                <small>{pets[name].about}</small>
              </span>
            </Button>
          );
        })}
      </div>
    </>
  );
}
