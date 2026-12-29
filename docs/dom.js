// Small helpers for building the page.

export const $ = (id) => document.getElementById(id);

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(className, text, onClick) {
  const node = element("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

// Show a sum with proper maths symbols.
export const prettySum = (expression) =>
  expression.replaceAll("*", "×").replaceAll("/", "÷").replaceAll("-", "−");
