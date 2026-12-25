/** Докато има заключване, сайтът не се презарежда сам (напр. качва се снимка, дори страницата вече да е сменена). */
let held = 0;

export function holdReload(): () => void {
  held++;
  let done = false;
  return () => {
    if (!done) held--;
    done = true;
  };
}

export const reloadHeld = () => held > 0;
