# `deslop-please` Structural Governance & Deep-Module Reference

> Source: [deterministic-machines/deslop-please](https://github.com/deterministic-machines/deslop-please)
> Theoretical Foundation: John Ousterhout, *A Philosophy of Software Design* (APOSD)

`deslop-please` is an opinionated static structure linter (analyzing dependency graphs via `cargo metadata` and `rust-analyzer` SCIP indexes in Rust workspaces) built to detect and eliminate structural degradation (**architectural slop**)—especially in codebases heavily shaped by AI coding agents.

---

## 1. Core Design Philosophy

1. **Deep Modules**:
   A great module resembles an iceberg: a **small, simple public interface** hiding a **large, complex implementation**. The more functionality a module delivers behind a narrow interface, the lower the cognitive load for developers (and the lower the token overhead for AI agents).
2. **Shallow Modules**:
   Modules whose public interface is nearly as complex as—or more complex than—their implementation (thin wrapper classes, pass-through functions, tiny files with multiple exports). They add system surface area and change amplification without encapsulating real complexity.
3. **Information Hiding**:
   Internal data structures, state fields, and representation details must stay strictly encapsulated inside their owning module; callers interact only through high-level, intent-expressing abstractions.
4. **Pull Complexity Downwards**:
   It is better for a module to handle tedious details, defaults, and edge cases internally than to push extra configuration knobs, internal state checks, or intermediate steps onto callers.
5. **Holistic First-Principles Refactoring**:
   **Never apply mechanical band-aids** to silence structural errors (e.g., adding mechanical `get_x()` / `set_x()` methods to hide a `field-leak`, or wrapping bad code in another pass-through layer). Every fix must ask from first principles: *"Why do these fields, functions, or module boundaries exist at all?"*

---

## 2. Core Structural Smells & Rules

### 1. `module-cycle`
* **Definition**: Module A directly or transitively depends on Module B, while Module B depends back on Module A.
* **Impact**: Breaks layered abstraction; neither module can be understood, evolved, or tested in isolation.
* **Remediation**:
  * Clarify the intended architectural layers: **which module logically sits below the other?**
  * Push shared lower-level concepts down into a foundational module, or merge two modules that are genuinely part of one cohesive abstraction, restoring a directed acyclic graph (DAG).

### 2. `tangle`
* **Definition**: An unstructured web of cross-dependencies between parent/child or sibling modules (e.g., core kernel tasks tightly intertwined with specific child timer logic), eroding clean layer separation even without a strict cycle.
* **Impact**: Changes cascade across boundaries; modules cannot evolve independently.
* **Remediation**:
  * Enforce clean, unidirectional dependency contracts and sever cross-layer back-references.

### 3. `field-leak`
* **Definition**: A type's internal fields or data structures (e.g., `RunQueue::items`) are exposed outside their defining module and accessed or mutated directly across external modules.
* **Impact**: Violates information hiding; changing internal representations breaks every external caller.
* **Remediation**:
  * Ask: *"Why do external modules need access to this field?"*
  * Do not paper over the leak with getters/setters. Move the logic that operates on the field **inside the module that owns the data**, exposing narrow, behavioral methods instead (Tell, Don't Ask).

### 4. `shallow-module`
* **Definition**: Callers interact with an overly wide public surface area relative to the minimal functionality a module provides (also encompasses cognitive bloat from wide directories and long files).
* **Impact**: Forces developers and AI agents to hold too many functions, types, and parameters in working memory, bloating context windows and producing fragile tests.
* **Remediation**:
  * Consolidate chatty, trivial wrappers and pass-through helpers into cohesive, deep modules with minimal public surface area.

---

## 3. Engineering Workflow & Tooling Integration

* **AI Agent Guidelines (`AGENTS.md` / `CLAUDE.md`)**:
  Commonly paired with repository-level `AGENTS.md` rules instructing AI agents to fix structural linter errors holistically from first principles rather than applying superficial workarounds.
* **Boundary Testing**:
  Shift tests away from fragile internal helpers toward the clean, narrow public interface of deep modules so internal refactors do not break tests.
* **CLI Reference (Rust Cargo Workspaces)**:
  * Install: `cargo install deslop-please`
  * Run check: `deslop-please`
  * Record existing debt / update allowlist: `deslop-please --update-allow .deslop-please.allow`
