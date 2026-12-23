const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function element(tagName) {
  return {
    tagName,
    children: [],
    append(...children) { this.children.push(...children); },
  };
}

const document = {
  createElement: element,
  createTextNode: (text) => ({ text }),
  body: { dataset: {} },
};
const context = vm.createContext({ document, fetch: () => new Promise(() => {}) });
vm.runInContext(fs.readFileSync(path.join(__dirname, "../public/project.js"), "utf8"), context);

test("detail text renders emphasis without interpreting HTML", () => {
  const container = element("p");
  context.renderDetailText(container, "Before **important <text>** and **more** after.");
  assert.deepEqual(container.children.map((child) => [child.tagName || "text", child.textContent || child.text]), [
    ["text", "Before "],
    ["strong", "important <text>"],
    ["text", " and "],
    ["strong", "more"],
    ["text", " after."],
  ]);
});

test("plain text and unmatched markers remain unchanged", () => {
  for (const text of ["Plain text.", "An **unmatched marker.", "Empty **** markers."]) {
    const container = element("p");
    context.renderDetailText(container, text);
    assert.deepEqual(container.children, [{ text }]);
  }
});

test("list items render emphasis", () => {
  const container = element("section");
  context.renderList(container, ["**Step:** Do the work."], true);
  const list = container.children[0];
  assert.equal(list.tagName, "ol");
  assert.equal(list.children[0].children[0].tagName, "strong");
  assert.equal(list.children[0].children[0].textContent, "Step:");
});
