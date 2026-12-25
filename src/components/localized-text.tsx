"use client";

import { Children, cloneElement, isValidElement, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

const subscribeToHydration = () => () => {};
const getHydratedSnapshot = () => true;
const getServerSnapshot = () => false;

function useHydrated() {
  return useSyncExternalStore(subscribeToHydration, getHydratedSnapshot, getServerSnapshot);
}

export function LocalizedText({ text, values }: { text: string; values?: Record<string, number | string> }) {
  const { t } = useTranslation();
  const ready = useHydrated();
  return ready ? (values ? t(text, values) : t(text)) : text;
}

export function LocalizedNav({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useTranslation();
  const ready = useHydrated();
  return <nav aria-label={ready ? t(label) : label}>{children}</nav>;
}

export function LocalizedContent({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const ready = useHydrated();
  const translateNode = (node: ReactNode): ReactNode => {
    if (typeof node === "string") {
      const text = node.trim();
      if (!text) return node;
      const leading = node.slice(0, node.indexOf(text));
      const trailing = node.slice(node.indexOf(text) + text.length);
      return `${leading}${t(text)}${trailing}`;
    }
    if (Array.isArray(node)) return Children.toArray(node).map(translateNode);
    if (isValidElement<{ children?: ReactNode; "aria-label"?: string; title?: string; placeholder?: string; alt?: string; "data-label"?: string }>(node)) {
      const props = node.props;
      const translatedProps: { "aria-label"?: string; title?: string; placeholder?: string; alt?: string; "data-label"?: string } = {};
      for (const attribute of ["aria-label", "title", "placeholder", "alt", "data-label"] as const) {
        if (typeof props[attribute] === "string") translatedProps[attribute] = t(props[attribute]!);
      }
      const localizedChildren = props.children === undefined ? undefined : translateNode(props.children);
      return cloneElement(node, translatedProps, localizedChildren);
    }
    return node;
  };
  return ready ? translateNode(children) : children;
}
