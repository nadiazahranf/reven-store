import { useEffect } from "preact/hooks";
import Router, { Route, route } from "preact-router";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { AdminShell } from "@/components/admin/admin-shell";
import { RequireAdmin } from "@/components/admin/require-admin";
import { Home } from "@/routes/home";
import { Catalog } from "@/routes/catalog";
import { Product } from "@/routes/product";
import { Cart } from "@/routes/cart";
import { HowToOrder } from "@/routes/how-to-order";
import { Blog, BlogPostDetail } from "@/routes/blog";
import { NotFound } from "@/routes/not-found";
import { AdminLogin } from "@/routes/admin/login";
import { AdminProducts } from "@/routes/admin/products";
import { AdminProductFormPage } from "@/routes/admin/product-form";

/** Shell storefront: header, outlet route, footer. */
function Storefront() {
  return (
    <>
      <a class="skip-link" href="#main">
        Lewati ke konten
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <Router>
          <Route path="/" component={Home} />
          <Route path="/produk" component={Catalog} />
          <Route path="/kategori/:slug" component={Catalog} />
          <Route path="/produk/:slug" component={Product} />
          <Route path="/keranjang" component={Cart} />
          <Route path="/cara-order" component={HowToOrder} />
          <Route path="/blog" component={Blog} />
          <Route path="/blog/:slug" component={BlogPostDetail} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <Footer />
    </>
  );
}

function AdminProductsRoute() {
  return (
    <RequireAdmin>
      <AdminShell dense surface="white">
        <AdminProducts />
      </AdminShell>
    </RequireAdmin>
  );
}

function AdminProductNewRoute() {
  return (
    <RequireAdmin>
      <AdminShell dense>
        <AdminProductFormPage mode="new" />
      </AdminShell>
    </RequireAdmin>
  );
}

function AdminProductEditRoute({ id }: { id?: string }) {
  return (
    <RequireAdmin>
      <AdminShell dense>
        <AdminProductFormPage mode="edit" id={id} />
      </AdminShell>
    </RequireAdmin>
  );
}

function AdminIndex() {
  useEffect(() => {
    route("/admin/products", true);
  }, []);
  return (
    <div class="container" role="status" aria-live="polite">
      Mengalihkan ke panel admin...
    </div>
  );
}

function AdminFallback() {
  useEffect(() => {
    route("/admin/products", true);
  }, []);
  return (
    <div class="container" role="status" aria-live="polite">
      Mengalihkan ke panel admin...
    </div>
  );
}

/** Route terpisah: area /admin tanpa Header/Footer storefront. */
export function App() {
  return (
    <Router onChange={() => window.scrollTo({ top: 0 })}>
      <Route path="/admin/login" component={AdminLogin} />
      <Route path="/admin/products" component={AdminProductsRoute} />
      <Route path="/admin/products/new" component={AdminProductNewRoute} />
      <Route path="/admin/products/:id" component={AdminProductEditRoute} />
      <Route path="/admin" component={AdminIndex} />
      <Route path="/admin/:rest*" component={AdminFallback} />
      <Route default component={Storefront} />
    </Router>
  );
}
