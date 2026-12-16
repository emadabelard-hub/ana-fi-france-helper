// App entry point - v3.0 (auth splash + lazy loading)
import { lazy, Suspense, useEffect, useRef } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/hooks/useTheme";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ProfileProvider } from "@/hooks/useProfile";
import MainLayout from "@/components/layout/MainLayout";
import GlobalErrorHandler from "@/components/app/GlobalErrorHandler";
import PageLoadBoundary from "@/components/app/PageLoadBoundary";
import AuthSplashScreen from "@/components/auth/AuthSplashScreen";
import RequireAuth from "@/components/auth/RequireAuth";
import CookieConsentBanner from "@/components/shared/CookieConsentBanner";
import AppUpdateBanner from "@/components/shared/AppUpdateBanner";
import { Loader2 } from "lucide-react";
import { loadCurrentDocument } from "@/lib/invoiceDraftStorage";

// Lazy-loaded pages
const Index = lazy(() => import("./pages/Index"));
const ProfilePage = lazy(() => import("@/pages/ProfilePage"));
const ProPage = lazy(() => import("@/pages/ProPage"));
const ProSettingsPage = lazy(() => import("@/pages/ProSettingsPage"));
const InvoiceCreatorPage = lazy(() => import("@/pages/InvoiceCreatorPage"));
const SmartDevisPage = lazy(() => import("@/pages/SmartDevisPage"));
const QuoteToInvoicePage = lazy(() => import("@/pages/QuoteToInvoicePage"));
const ImageQuoteToInvoicePage = lazy(() => import("@/pages/ImageQuoteToInvoicePage"));
const DocumentsListPage = lazy(() => import("@/pages/DocumentsListPage"));
const ArchiveAccountingPage = lazy(() => import("@/pages/ArchiveAccountingPage"));
const ProAdminAssistantPage = lazy(() => import("@/pages/ProAdminAssistantPage"));
const CVGeneratorPage = lazy(() => import("@/pages/CVGeneratorPage"));
const AdminPage = lazy(() => import("@/pages/AdminPage"));
const AdminModerationOpportunitesPage = lazy(() => import("@/pages/AdminModerationOpportunitesPage"));
const NewsPage = lazy(() => import("@/pages/NewsPage"));
const AIAssistantPage = lazy(() => import("./pages/AIAssistantPage"));
const PremiumConsultationPage = lazy(() => import("./pages/PremiumConsultationPage"));
const PeinturePage = lazy(() => import("./pages/PeinturePage"));
const ConsultationsPage = lazy(() => import("./pages/ConsultationsPage"));
const LanguageSchoolPage = lazy(() => import("./pages/LanguageSchoolPage"));
const PaymentSuccessPage = lazy(() => import("./pages/PaymentSuccessPage"));
const UniversalAdminAssistantPage = lazy(() => import("./pages/UniversalAdminAssistantPage"));
const ServiceRequestPage = lazy(() => import("./pages/ServiceRequestPage"));
const SupportPage = lazy(() => import("./pages/SupportPage"));
const ExpensesPage = lazy(() => import("./pages/ExpensesPage"));
const DocumentHubPage = lazy(() => import("./pages/DocumentHubPage"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const ClientsPage = lazy(() => import("./pages/ClientsPage"));
const ClientDetailPage = lazy(() => import("./pages/ClientDetailPage"));
const ChantiersPage = lazy(() => import("./pages/ChantiersPage"));
const ChantierDetailPage = lazy(() => import("./pages/ChantierDetailPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const PricingSettingsPage = lazy(() => import("./pages/PricingSettingsPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const VerifyDocumentPage = lazy(() => import("./pages/VerifyDocumentPage"));
const TranslatorPage = lazy(() => import("./pages/TranslatorPage"));
const MyDocumentsPage = lazy(() => import("./pages/MyDocumentsPage"));
const SignaturePage = lazy(() => import("./pages/SignaturePage"));
const ChantierReportSignPage = lazy(() => import("./pages/ChantierReportSignPage"));
const ChantierReportPage = lazy(() => import("./pages/ChantierReportPage"));
const InvitePage = lazy(() => import("./pages/InvitePage"));
const ComptablePage = lazy(() => import("./pages/ComptablePage"));
const CreerMaSocietePage = lazy(() => import("./pages/CreerMaSocietePage"));
const AnafyTranslatePage = lazy(() => import("./pages/AnafyTranslatePage"));
const ProjectAnalysisPage = lazy(() => import("./pages/ProjectAnalysisPage"));
const AnalyseCompleteTestPage = lazy(() => import("./pages/AnalyseCompleteTestPage"));
const ProjectAnalysisProPage = lazy(() => import("./pages/ProjectAnalysisProPage"));
const PaiementCreationPage = lazy(() => import("./pages/PaiementCreationPage"));
const MaCreationPage = lazy(() => import("./pages/MaCreationPage"));
const SupplierInvoicesPage = lazy(() => import("./pages/accounting/SupplierInvoicesPage"));
const SupplierInvoiceDetailPage = lazy(() => import("./pages/accounting/SupplierInvoiceDetailPage"));
const ZoneVisionTestPage = lazy(() => import("./pages/ZoneVisionTestPage"));

const PublicInvoicePage = lazy(() => import("./pages/PublicInvoicePage"));
const OpportunitesPage = lazy(() => import("./pages/OpportunitesPage"));
const OpportuniteSectorPage = lazy(() => import("./pages/OpportuniteSectorPage"));
const PublierAnnoncePage = lazy(() => import("./pages/PublierAnnoncePage"));
const AnnoncesListPage = lazy(() => import("./pages/AnnoncesListPage"));
const AnnonceDetailPage = lazy(() => import("./pages/AnnonceDetailPage"));
const MesAnnoncesPage = lazy(() => import("./pages/MesAnnoncesPage"));
const MesFavorisPage = lazy(() => import("./pages/MesFavorisPage"));
const ContactAnnoncePage = lazy(() => import("./pages/ContactAnnoncePage"));
const MessagesListPage = lazy(() => import("./pages/MessagesListPage"));
const MessageThreadPage = lazy(() => import("./pages/MessageThreadPage"));
const DocumentAnalyzerPage = lazy(() => import("./pages/DocumentAnalyzerPage"));
const NotFound = lazy(() => import("./pages/NotFound"));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const LAST_ROUTE_KEY = 'app_last_route_v1';
const RESUME_ENTRY_ROUTES = new Set(['/', '/home', '/index']);

const isResumeEntryRoute = (pathname: string) => RESUME_ENTRY_ROUTES.has(pathname);
const getRoutePathname = (route: string) => route.split(/[?#]/, 1)[0] || route;

const RouteResumeManager = () => {
  const location = useLocation();

  // Auto-resume DISABLED — was forcing users back to /pro/invoice-creator on every load.
  // Home (/) must always be the default landing page.
  useEffect(() => {
    if (isResumeEntryRoute(location.pathname)) return;
    try {
      localStorage.setItem(LAST_ROUTE_KEY, `${location.pathname}${location.search}${location.hash}`);
    } catch {
      // Ignore storage failures
    }
  }, [location.hash, location.pathname, location.search]);

  return null;
};

const queryClient = new QueryClient();

const AppRoutes = () => {
  const { isLoading } = useAuth();

  // Show professional splash screen while verifying session
  if (isLoading) {
    return <AuthSplashScreen />;
  }

  return (
    <BrowserRouter>
      <RouteResumeManager />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public signature page — no MainLayout/auth */}
          <Route path="/sign/:token" element={<SignaturePage />} />
          {/* Public chantier report client signature — token-based, no auth */}
          <Route path="/rapport/:token" element={<ChantierReportSignPage />} />
          {/* Public accountant access page — token-based, no MainLayout/auth */}
          <Route path="/comptable" element={<ComptablePage />} />
          {/* Public chantier invitation page — token-based, no MainLayout */}
          <Route path="/invite/:token" element={<InvitePage />} />
          {/* Public company creation wizard — no auth required */}
          <Route path="/creer-ma-societe" element={<CreerMaSocietePage />} />
          {/* Public: translated French admin sites index */}
          <Route path="/anafy-translate" element={<AnafyTranslatePage />} />
          <Route path="/analyser-mon-projet" element={<ProjectAnalysisPage />} />
          <Route path="/analyse-complete-test" element={<AnalyseCompleteTestPage />} />
          <Route path="/analyser-projet-pro" element={<ProjectAnalysisProPage />} />
          {/* Public: devis from architect (placeholder) */}
          {/* Public invoice portal — token-based, no auth */}
          <Route path="/invoice/:token" element={<PublicInvoicePage />} />
          <Route
            path="*"
            element={
              <MainLayout>
                <Suspense fallback={<PageLoader />}>
                  <RequireAuth>
                    <Routes>
                      <Route path="/" element={<Index />} />
                      <Route path="/home" element={<Index />} />
                      <Route path="/index" element={<Index />} />
                      <Route path="/news" element={<NewsPage />} />
                      <Route path="/profile" element={<ProfilePage />} />
                      <Route path="/pro" element={<ProPage />} />
                      <Route path="/pro/invoice-creator" element={<InvoiceCreatorPage />} />
                      <Route path="/pro/smart-devis" element={<SmartDevisPage />} />
                      <Route path="/pro/document-analyzer" element={<DocumentAnalyzerPage />} />
                      <Route path="/pro/quote-to-invoice" element={<QuoteToInvoicePage />} />
                      <Route path="/pro/image-quote-to-invoice" element={<ImageQuoteToInvoicePage />} />
                      <Route path="/pro/documents" element={<DocumentsListPage />} />
                      <Route path="/pro/archive" element={<ArchiveAccountingPage />} />
                      <Route path="/pro/admin-assistant" element={<ProAdminAssistantPage />} />
                      <Route path="/pro/cv-generator" element={<CVGeneratorPage />} />
                      <Route path="/pro/settings" element={<ProSettingsPage />} />
                      <Route path="/ai-assistant" element={<AIAssistantPage />} />
                      <Route path="/premium-consultation" element={<PremiumConsultationPage />} />
                      <Route path="/consultations" element={<ConsultationsPage />} />
                      <Route path="/pro/peinture" element={<PeinturePage />} />
                      <Route path="/language-school" element={<LanguageSchoolPage />} />
                      <Route path="/universal-admin-assistant" element={<UniversalAdminAssistantPage />} />
                      <Route path="/service-request" element={<ServiceRequestPage />} />
                      <Route path="/payment-success" element={<PaymentSuccessPage />} />
                      <Route path="/support" element={<SupportPage />} />
                      <Route path="/expenses" element={<ExpensesPage />} />
                      <Route path="/accounts" element={<ExpensesPage />} />
                      <Route path="/document-hub" element={<DocumentHubPage />} />
                      <Route path="/admin" element={<AdminPage />} />
                      <Route path="/admin/opportunites/moderation" element={<AdminModerationOpportunitesPage />} />
                      <Route path="/legal" element={<LegalPage />} />
                      <Route path="/clients" element={<ClientsPage />} />
                      <Route path="/clients/:id" element={<ClientDetailPage />} />
                      <Route path="/chantiers" element={<ChantiersPage />} />
                      <Route path="/chantiers/:id" element={<ChantierDetailPage />} />
                      <Route path="/reset-password" element={<ResetPasswordPage />} />
                      <Route path="/pro/pricing-settings" element={<PricingSettingsPage />} />
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/verify/:id" element={<VerifyDocumentPage />} />
                      <Route path="/translator" element={<TranslatorPage />} />
                      <Route path="/my-documents" element={<MyDocumentsPage />} />
                      <Route path="/chantier-report" element={<ChantierReportPage />} />
                      <Route path="/paiement-creation" element={<PaiementCreationPage />} />
                      <Route path="/ma-creation" element={<MaCreationPage />} />
                      <Route path="/opportunites" element={<OpportunitesPage />} />
                      <Route path="/opportunites/publier" element={<PublierAnnoncePage />} />
                      <Route path="/opportunites/annonces" element={<AnnoncesListPage />} />
                      <Route path="/opportunites/annonces/:id" element={<AnnonceDetailPage />} />
                      <Route path="/opportunites/annonces/:id/contact" element={<ContactAnnoncePage />} />
                      <Route path="/opportunites/mes-annonces" element={<MesAnnoncesPage />} />
                      <Route path="/opportunites/mes-annonces/:id/modifier" element={<PublierAnnoncePage />} />
                      <Route path="/opportunites/mes-favoris" element={<MesFavorisPage />} />
                      <Route path="/opportunites/messages" element={<MessagesListPage />} />
                      <Route path="/opportunites/messages/:id" element={<MessageThreadPage />} />
                      <Route path="/opportunites/:sector" element={<OpportuniteSectorPage />} />
                      <Route path="/accounting/supplier-invoices" element={<SupplierInvoicesPage />} />
                      <Route path="/accounting/supplier-invoices/:id" element={<SupplierInvoiceDetailPage />} />
                      <Route path="/dev/zone-vision-test" element={<ZoneVisionTestPage />} />
                      <Route path="*" element={<NotFound />} />

                    </Routes>
                  </RequireAuth>
                </Suspense>
              </MainLayout>

            }
          />
        </Routes>
      </Suspense>
      <CookieConsentBanner />
      <AppUpdateBanner />
    </BrowserRouter>

  );
};

const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ProfileProvider>
          <LanguageProvider>
            <ThemeProvider>
              <TooltipProvider>
                <GlobalErrorHandler />
                <Toaster />
                <Sonner />
                <PageLoadBoundary><AppRoutes /></PageLoadBoundary>
              </TooltipProvider>
            </ThemeProvider>
          </LanguageProvider>
        </ProfileProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
