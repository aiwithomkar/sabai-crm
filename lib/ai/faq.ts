import { create, insert, search } from "@orama/orama";
import { RunnableLambda } from "@langchain/core/runnables";
import { Annotation, END, START, StateGraph } from "@langchain/langgraph";

// Approved, fictional answers. Only these records enter the index.
const articles = [
  { id: "scope", keywords: "price pricing cost quote estimate scope", answer: "The demo agency prepares a quote after reviewing the requirements. What would you like the project to cover?" },
  { id: "booking", keywords: "book booking discovery call appointment schedule", answer: "A team member can arrange a discovery call. Which day and time would suit you?" },
  { id: "inbox", keywords: "inbox instagram whatsapp inquiries ads messages", answer: "The demo service organizes incoming ad inquiries for staff to review and follow up. Which channel are you running ads on?" },
  { id: "prototype", keywords: "prototype proof concept poc pilot sample", answer: "The demo agency starts with a small proof of concept so the team can try the workflow before deciding on the full build." }
];
const vocabulary = [...new Set(articles.flatMap(a => a.keywords.split(" ")))];
const synonyms: Record<string, string> = {
  charges: "pricing", quotation: "quote", meeting: "appointment", consultation: "discovery",
  enquiries: "inquiries", adverts: "ads", mockup: "prototype", trial: "pilot"
};
const words = (text: string) => text.toLowerCase().match(/[a-z]+/g) ?? [];
function encode(text: string) {
  const tokens = new Set(words(text));
  return vocabulary.map(word => Number(tokens.has(word)));
}
const index = create({ schema: { vector: `vector[${vocabulary.length}]` as `vector[${number}]`, answer: "string" } });
for (const article of articles) insert(index, { id: article.id, vector: encode(article.keywords), answer: article.answer });

type Evidence = { id: string; answer: string };
const retrieve = RunnableLambda.from(async (query: string): Promise<Evidence | null> => {
  const value = encode(query);
  if (!value.includes(1)) return null;
  const result = await search(index, { mode: "vector", vector: { property: "vector", value }, similarity: 0.35, limit: 2 });
  const [best, runnerUp] = result.hits;
  if (!best || (runnerUp && best.score - runnerUp.score < 0.1)) return null;
  return { id: best.id, answer: String(best.document.answer) };
});

const State = Annotation.Root({
  query: Annotation<string>(),
  attempts: Annotation<number>(),
  evidence: Annotation<Evidence | null>()
});
const workflow = new StateGraph(State)
  .addNode("lookup", async state => ({
    evidence: await retrieve.invoke(state.query), attempts: state.attempts + 1
  }))
  .addNode("expand", state => ({ query: words(state.query).map(w => synonyms[w] ?? w).join(" ") }))
  .addEdge(START, "lookup")
  .addConditionalEdges("lookup", state => state.evidence || state.attempts >= 2 ? END : "expand")
  .addEdge("expand", "lookup")
  .compile();

export function findFaq(query: string) {
  return workflow.invoke({ query: query.slice(0, 2000), attempts: 0, evidence: null });
}
