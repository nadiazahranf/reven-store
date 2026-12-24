import Router, { Route } from "preact-router";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Home } from "@/routes/home";
import { Catalog } from "@/routes/catalog";
import { Product } from "@/routes/product";
import { Cart } from "@/routes/cart";
import { HowToOrder } from "@/routes/how-to-order";
import { Blog, BlogPostDetail } from "@/routes/blog";
import { NotFound } from "@/routes/not-found";

/** Shell aplikasi: header, outlet route, footer. */
export function App() {
  return (
    <>
      <a class="skip-link" href="#main">
        Lewati ke konten
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <Router onChange={() => window.scrollTo({ top: 0 })}>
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
