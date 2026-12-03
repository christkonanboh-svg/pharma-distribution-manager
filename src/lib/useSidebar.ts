import { useCallback, useState } from "react";
import { readStorage, writeStorage } from "./storage";

const KEY = "dpci-sidebar";

/** État replié/déplié de la barre latérale, mémorisé entre les visites. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => readStorage(KEY) === "collapsed");
  const toggle = useCallback(() => {
    setCollapsed((c) => {
      writeStorage(KEY, c ? "expanded" : "collapsed");
      return !c;
    });
  }, []);
  return [collapsed, toggle];
}
