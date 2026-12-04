import { fireEvent, render, screen, cleanup, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ProjectAnalysisPage from "../pages/ProjectAnalysisPage";

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ isRTL: false }) }));
const { maybeSingle, loadSelection, saveSelection, clearSelection } = vi.hoisted(() => ({
  maybeSingle: vi.fn(),
  loadSelection: vi.fn(),
  saveSelection: vi.fn(),
  clearSelection: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
} }));
vi.mock("@/lib/projectAnalysisSelectionStorage", () => ({
  loadProjectAnalysisSelection: loadSelection,
  saveProjectAnalysisSelection: saveSelection,
  clearProjectAnalysisSelection: clearSelection,
}));
vi.mock("@/lib/docxExtractor", () => ({ extractTextFromDocx: vi.fn() }));
vi.mock("@/lib/pdfIngest", () => ({ ingestPdf: vi.fn(), ingestImage: vi.fn() }));
vi.mock("@/lib/projectDocumentIngest", () => ({ extractProjectDocx: vi.fn(), ingestProjectPdf: vi.fn() }));

beforeEach(() => {
  loadSelection.mockResolvedValue([]);
  saveSelection.mockResolvedValue(undefined);
  clearSelection.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); sessionStorage.clear(); vi.clearAllMocks(); });
const file = (name: string, type = "") => new File([name], name, { type });
const pick = (container: HTMLElement, files: File[]) => {
  const input = container.querySelector("input[type=file]");
  if (!input) throw new Error("File input missing");
  fireEvent.change(input, { target: { files } });
};
const renderEmptySelection = async () => {
  const view = render(<ProjectAnalysisPage />);
  await waitFor(() => expect(screen.getByRole("button", { name: "Ajouter des documents" })).toBeEnabled());
  return view;
};

describe("Sélection de documents du projet", () => {
  it("conserve Word, PDF et JPEG aux types Android génériques lors d'ajouts et d'annulation", async () => {
    const { container } = await renderEmptySelection();
    pick(container, [file("chantier.DOCX", "application/octet-stream")]);
    pick(container, [file("plan.PDF", "application/octet-stream"), file("photo.JPEG")]);
    pick(container, []);
    pick(container, [file("chantier.DOCX", "application/octet-stream")]);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("chantier.DOCX")).toBeInTheDocument();
    expect(screen.getByText("plan.PDF")).toBeInTheDocument();
    expect(screen.getByText("photo.JPEG")).toBeInTheDocument();
  });
  it("un format non pris en charge ne supprime pas les documents déjà sélectionnés", async () => {
    const { container } = await renderEmptySelection();
    pick(container, [file("plan.pdf")]);
    pick(container, [file("ancien.doc"), file("photo.jpeg")]);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("ancien.doc")).toBeNull();
    expect(screen.getByText("plan.pdf")).toBeInTheDocument();
  });
  it("attend la reprise existante avant la sélection, puis conserve les fichiers si aucun job n'existe", async () => {
    let finish: ((value: { data: null }) => void) | undefined;
    maybeSingle.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    sessionStorage.setItem("anafypro_project_analysis_job", JSON.stringify({ id: "old" }));
    const { container } = render(<ProjectAnalysisPage />);
    expect(screen.getByRole("button", { name: "Ajouter des documents" })).toBeDisabled();
    await act(async () => { finish?.({ data: null }); });
    await waitFor(() => expect(screen.getByRole("button", { name: "Ajouter des documents" })).toBeEnabled());
    pick(container, [file("plan.pdf"), file("chantier.docx")]);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
  it("préserve l'accès à une analyse active sans lancer une nouvelle analyse", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { id: "active", status: "running", current_step: "doc:0", step_results: {} } });
    sessionStorage.setItem("anafypro_project_analysis_job", JSON.stringify({ id: "active", count: 2 }));
    render(<ProjectAnalysisPage />);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Ajouter des documents" })).toBeNull());
    expect(sessionStorage.getItem("anafypro_project_analysis_job")).toContain("active");
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });
  it("conserve 20 documents maximum lors d'une sélection multiple puis d'un ajout", async () => {
    const { container } = await renderEmptySelection();
    pick(container, Array.from({ length: 18 }, (_, i) => file(`plan${i}.pdf`, "application/pdf")));
    expect(screen.getAllByRole("listitem")).toHaveLength(18);
    pick(container, [file("ajout1.docx"), file("ajout2.JPG"), file("ajout3.PNG")]);
    expect(screen.getAllByRole("listitem")).toHaveLength(20);
    expect(screen.queryByText("ajout3.PNG")).toBeNull();
  });
  it("formats conservés, extension Android reconnue et retrait individuel", async () => {
    const { container } = await renderEmptySelection();
    pick(container, [file("a.PDF"), file("b.DOCX", "application/octet-stream"), file("c.JPG"), file("d.JPEG"), file("e.PNG"), file("f.xlsx"), file("g.txt")]);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(screen.getAllByRole("button", { name: "Retirer" })[1]);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.queryByText("b.DOCX")).toBeNull();
    expect(screen.getByText("a.PDF")).toBeInTheDocument();
  });
  it("retrouve le vrai fichier sélectionné après un rechargement de la page", async () => {
    let stored: Array<{ id: string; file: File; kind: "pdf" | "docx" | "jpeg" | "png" }> = [];
    loadSelection.mockImplementation(() => Promise.resolve(stored));
    saveSelection.mockImplementation(documents => {
      stored = documents.map(document => ({ ...document }));
      return Promise.resolve();
    });

    const first = await renderEmptySelection();
    pick(first.container, [file("plan-recharge.pdf", "application/pdf")]);
    expect(screen.getByText("plan-recharge.pdf")).toBeInTheDocument();
    await waitFor(() => expect(saveSelection).toHaveBeenCalledTimes(1));
    first.unmount();

    render(<ProjectAnalysisPage />);
    expect(await screen.findByText("plan-recharge.pdf")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Ajouter d'autres documents" })).toBeEnabled());
    expect(stored[0].file.size).toBe(file("plan-recharge.pdf", "application/pdf").size);
  });
});
