import { Children, Fragment, isValidElement } from "react";

/** Plain text of a React node: "Name" or ["AB", " · ", "Name"] become "Name" / "AB · Name". */
export const textOf = (node) => {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf(node.props.children);
  return "";
};

/**
 * The options inside a <Select>, read from its <option> children the way a native select would:
 * Fragments and arrays are flattened, null/false children are skipped, and an option without a value
 * uses its text. Returns [{ value (string), label (node), text, disabled }].
 */
export const readOptions = (children) => {
  const out = [];
  const walk = (nodes) =>
    Children.toArray(nodes).forEach((child) => {
      if (!isValidElement(child)) return;
      if (child.type === Fragment) {
        walk(child.props.children);
        return;
      }
      if (child.type !== "option") return;
      const text = textOf(child.props.children);
      out.push({
        value: child.props.value === undefined || child.props.value === null ? text : String(child.props.value),
        label: child.props.children,
        text,
        disabled: Boolean(child.props.disabled),
      });
    });
  walk(children);
  return out;
};

/** The next enabled option index from `from` going `step` (1 or -1), or `from` if there is none. Does not wrap. */
export const stepIndex = (options, from, step) => {
  for (let i = from + step; i >= 0 && i < options.length; i += step) {
    if (!options[i].disabled) return i;
  }
  return from;
};

export const firstEnabled = (options) => options.findIndex((option) => !option.disabled);
export const lastEnabled = (options) => {
  for (let i = options.length - 1; i >= 0; i -= 1) if (!options[i].disabled) return i;
  return -1;
};

/**
 * Type-ahead: the index of the enabled option whose text starts with `typed` (case-insensitive).
 * Typing one letter repeatedly cycles through the options with that letter, starting after `from`;
 * a longer string searches from `from` itself. Returns -1 when nothing matches.
 */
export const matchTypeAhead = (options, typed, from) => {
  const needle = typed.toLowerCase();
  if (!needle) return -1;
  const repeated = [...needle].every((char) => char === needle[0]);
  const search = repeated ? needle[0] : needle;
  const start = repeated ? from + 1 : Math.max(from, 0);
  for (let offset = 0; offset < options.length; offset += 1) {
    const index = (start + offset) % options.length;
    if (!options[index].disabled && options[index].text.toLowerCase().startsWith(search)) return index;
  }
  return -1;
};
