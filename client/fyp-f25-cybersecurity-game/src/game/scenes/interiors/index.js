// ============================================================
// The 6 interior scenes. Each is a thin InteriorScene with its
// own key (CityScene door routing uses LOCATIONS[].sceneKey) and
// layout. The Street is CityScene itself.
// ============================================================

import InteriorScene from "../InteriorScene";
import { HOME, MAIL, BANK, OFFICE, HOSPITAL, PLANT_LAYOUT } from "./layouts";

export class HomeScene extends InteriorScene {
  constructor() {
    super("HomeScene", HOME);
  }
}

export class MailCentreScene extends InteriorScene {
  constructor() {
    super("MailCentreScene", MAIL);
  }
}

export class BankScene extends InteriorScene {
  constructor() {
    super("BankScene", BANK);
  }
}

export class OfficeScene extends InteriorScene {
  constructor() {
    super("OfficeScene", OFFICE);
  }
}

export class HospitalScene extends InteriorScene {
  constructor() {
    super("HospitalScene", HOSPITAL);
  }
}

export class PowerPlantScene extends InteriorScene {
  constructor() {
    super("PowerPlantScene", PLANT_LAYOUT);
  }
}

export const INTERIOR_SCENES = [
  HomeScene,
  MailCentreScene,
  BankScene,
  OfficeScene,
  HospitalScene,
  PowerPlantScene,
];
