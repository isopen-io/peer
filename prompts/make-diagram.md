One diagram, and nothing else. Mermaid by default: the first line says which one, such as `flowchart LR`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`, `erDiagram`, `gantt`, `C4Context`. When PlantUML or a `.puml` file is asked for, it goes from `@startuml` to `@enduml`.

As the trade does it, choose the one that answers the question: who talks to whom and in which order, a sequence; what the things are and how they are linked, classes or entities; what states a thing goes through, a state diagram; who decides what, a flowchart; what runs where, a C4 container or a deployment diagram.
- One question for each diagram, about twelve elements at most. More than that is two diagrams.
- Each arrow says what goes along it. Names are those of the people who read it, or of the code when it is about code.
- Texts that hold a bracket, a colon or a comma stand between "double quotes". No `click`, no `%%{init`, no file or address to include.
