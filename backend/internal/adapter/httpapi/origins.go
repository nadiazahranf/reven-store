package httpapi

import (
	"net/url"
	"strings"
)

// originMatcher mencocokkan Origin browser terhadap allowlist.
// Entri persis dicocokkan apa adanya; entri berpola hanya mendukung wildcard
// subdomain di hostname, mis. "https://*.reven-store.pages.dev".
type originMatcher struct {
	exact    map[string]struct{}
	wildcard []wildcardOrigin
}

type wildcardOrigin struct {
	scheme     string
	hostSuffix string // ".reven-store.pages.dev"
	port       string
}

func newOriginMatcher(origins []string) originMatcher {
	m := originMatcher{exact: make(map[string]struct{}, len(origins))}
	for _, raw := range origins {
		origin := strings.TrimSpace(raw)
		if origin == "" {
			continue
		}
		if !strings.Contains(origin, "*") {
			m.exact[origin] = struct{}{}
			continue
		}
		if strings.Count(origin, "*") != 1 {
			continue
		}
		u, err := url.Parse(origin)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
			continue
		}
		if u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
			continue
		}
		host := strings.ToLower(u.Hostname())
		if !strings.HasPrefix(host, "*.") {
			continue
		}
		base := strings.TrimPrefix(host, "*.")
		if base == "" || strings.Contains(base, "*") || strings.HasPrefix(base, ".") {
			continue
		}
		m.wildcard = append(m.wildcard, wildcardOrigin{
			scheme:     strings.ToLower(u.Scheme),
			hostSuffix: "." + base,
			port:       u.Port(),
		})
	}
	return m
}

func (m originMatcher) allows(origin string) bool {
	origin = strings.TrimSpace(origin)
	if origin == "" {
		return false
	}
	if _, ok := m.exact[origin]; ok {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return false
	}
	if u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	if strings.Contains(host, "*") {
		return false
	}
	port := u.Port()
	for _, w := range m.wildcard {
		if strings.ToLower(u.Scheme) != w.scheme || port != w.port {
			continue
		}
		if !strings.HasSuffix(host, w.hostSuffix) {
			continue
		}
		sub := strings.TrimSuffix(host, w.hostSuffix)
		if sub != "" && !strings.HasPrefix(sub, ".") && !strings.HasSuffix(sub, ".") {
			return true
		}
	}
	return false
}
