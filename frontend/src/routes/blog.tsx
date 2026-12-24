import { Link } from "@/components/link";
import { EmptyState } from "@/components/empty-state";
import { BLOG_POSTS, findBlogPost, getRelatedPosts, type BlogPost } from "@/data/blog";
import { formatDate, imageUrl } from "@/lib/format";
import { useDocumentMeta } from "@/lib/seo";
import styles from "@/styles/blog.module.css";

/** Kartu artikel untuk grid blog dan blok artikel terkait. */
function PostCard({ post, headingLevel = "h2" }: { post: BlogPost; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  const href = `/blog/${post.slug}`;

  return (
    <article class={styles.blogCard}>
      <Link href={href} class={styles.blogCardMedia} tabIndex={-1} aria-hidden="true">
        <img
          src={imageUrl(post.cover, 800)}
          alt=""
          width={800}
          height={600}
          loading="lazy"
          decoding="async"
        />
      </Link>
      <div class={styles.blogCardBody}>
        <p class={styles.blogCardMeta}>
          <span>{post.category}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
        </p>
        <Heading class={styles.blogCardTitle}>
          <Link href={href}>{post.title}</Link>
        </Heading>
        <p class={styles.blogCardExcerpt}>{post.excerpt}</p>
        <Link href={href} class={styles.blogCardLink}>
          Baca artikel →
        </Link>
      </div>
    </article>
  );
}

/** Halaman jurnal/blog internal: breadcrumb ringkas lalu seluruh daftar artikel. */
export function Blog() {
  useDocumentMeta(
    "Blog",
    "Jurnal Reven Leather: cerita workshop, panduan kulit asli, kolaborasi, dan kegiatan komunitas.",
  );

  return (
    <div class="container">
      <header class={`${styles.blogHead} ${styles.blogIndexHead}`}>
        <nav class={styles.blogBreadcrumb} aria-label="Breadcrumb">
          <Link href="/">Beranda</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Blog</span>
        </nav>
      </header>

      {BLOG_POSTS.length === 0 ? (
        <div class={styles.blogEmpty}>
          <EmptyState
            title="Belum ada artikel"
            text="Kami sedang menyiapkan cerita baru dari workshop. Sementara itu, jelajahi koleksi produk kami."
            actionHref="/produk"
            actionLabel="Lihat katalog"
          />
        </div>
      ) : (
        <div class={styles.blogGrid}>
          {BLOG_POSTS.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Halaman baca artikel: /blog/:slug. */
export function BlogPostDetail({ slug }: { slug?: string }) {
  const post = findBlogPost(slug);

  useDocumentMeta(post ? post.title : "Artikel tidak ditemukan", post?.excerpt);

  if (!post) {
    return (
      <div class="container">
        <header class={styles.blogHead}>
          <nav class={styles.blogBreadcrumb} aria-label="Breadcrumb">
            <Link href="/">Beranda</Link>
            <span aria-hidden="true">/</span>
            <Link href="/blog">Blog</Link>
          </nav>
          <p class={styles.blogEyebrow}>Jurnal Reven</p>
          <h1 class={styles.blogTitle}>Artikel tidak ditemukan</h1>
        </header>
        <div class={styles.blogEmpty}>
          <EmptyState
            title="Tulisan ini mungkin sudah dipindahkan"
            text="Kembali ke daftar artikel untuk melihat cerita lain dari workshop kami."
            actionHref="/blog"
            actionLabel="Lihat semua artikel"
          />
        </div>
      </div>
    );
  }

  const related = getRelatedPosts(post.slug);

  return (
    <div class="container">
      <header class={styles.postHead}>
        <nav class={styles.blogBreadcrumb} aria-label="Breadcrumb">
          <Link href="/">Beranda</Link>
          <span aria-hidden="true">/</span>
          <Link href="/blog">Blog</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{post.category}</span>
        </nav>
        <p class={styles.blogEyebrow}>{post.category}</p>
        <h1 class={styles.postTitle}>{post.title}</h1>
        <p class={styles.postLead}>{post.excerpt}</p>
        <p class={styles.postByline}>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span aria-hidden="true">·</span>
          <span>{post.readingMinutes} menit baca</span>
        </p>
      </header>

      <figure class={styles.postCover}>
        <img
          src={imageUrl(post.cover, 1200)}
          alt={post.coverAlt}
          width={1200}
          height={675}
          loading="eager"
          decoding="async"
        />
      </figure>

      <div class={styles.postLayout}>
        <article class={styles.postBody}>
          {post.content.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </article>

        <aside class={styles.postAside} aria-label="Informasi artikel">
          <dl class={styles.postMeta}>
            <div class={styles.postMetaRow}>
              <dt>Kategori</dt>
              <dd>{post.category}</dd>
            </div>
            <div class={styles.postMetaRow}>
              <dt>Tanggal</dt>
              <dd>
                <time dateTime={post.date}>{formatDate(post.date)}</time>
              </dd>
            </div>
            <div class={styles.postMetaRow}>
              <dt>Tag</dt>
              <dd>
                <span class={styles.postTags}>
                  {post.tags.map((tag) => (
                    <span key={tag} class={styles.postTag}>
                      {tag}
                    </span>
                  ))}
                </span>
              </dd>
            </div>
          </dl>
          <Link href="/blog" class={styles.postBack}>
            ← Kembali ke blog
          </Link>
        </aside>
      </div>

      {related.length > 0 && (
        <section class={styles.relatedSection} aria-labelledby="blog-related-title">
          <div class={styles.relatedHead}>
            <h2 id="blog-related-title" class={styles.relatedTitle}>
              Artikel lainnya
            </h2>
            <Link href="/blog" class={styles.relatedLink}>
              Semua artikel
            </Link>
          </div>
          <div class={styles.blogGrid}>
            {related.map((item) => (
              <PostCard key={item.slug} post={item} headingLevel="h3" />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
