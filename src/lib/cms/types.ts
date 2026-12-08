/**
 * The subset of the Eshobe CMS Theme API (`contractVersion = 1`) this theme consumes.
 *
 * Types here mirror the CMS Theme API contract (`docs/themes/cms-api.md`,
 * `docs/themes/standard.md`, `docs/themes/manifest-and-settings.md`) and the CMS
 * collections: `pages`, `posts`, `categories`, `media`, `header`/`footer` singletons,
 * `menus`, `redirects`, `comments`, `forms`, `form-submissions`, and the custom content
 * & taxonomy collections (`content-type-definitions`, `content-entries`,
 * `taxonomy-definitions`, `taxonomy-terms`, `entry-term-relations`,
 * `content-relations`).
 */

export type Locale = 'fa' | 'en'
export type SiteType = 'business' | 'portfolio' | 'store'
export type SiteStatus = 'active' | 'suspended' | 'archived'

export type ResponsiveFontSizeLayer = {
  desktop: number
  tablet: number
  mobile: number
}

/**
 * Resolved `responsiveFontSize` setting emitted by `GET /api/site` under
 * `themeRuntime.settings` (`settingsVersion: 1`), or a partial override object.
 */
export type ResponsiveFontSizeSettingValue = {
  desktop?: number
  tablet?: number
  mobile?: number
  unit?: 'px'
  locales?: Partial<Record<Locale, Partial<ResponsiveFontSizeLayer>>>
}

export type ThemeSettingValue = boolean | number | string | ResponsiveFontSizeSettingValue

export type Media = {
  id: string
  url?: null | string
  alt?: null | string
  caption?: unknown
  width?: null | number
  height?: null | number
  mimeType?: null | string
  filesize?: null | number
  focalX?: null | number
  focalY?: null | number
  updatedAt?: null | string
  sizes?: null | Record<string, { url?: null | string; width?: null | number; height?: null | number }>
}

export type MediaRef = Media | string | null | undefined

export type LinkReference = {
  relationTo: 'pages' | 'posts'
  value: string | { id: string; slug?: null | string; title?: null | string }
}

export type CmsLink = {
  type?: 'custom' | 'reference'
  label?: null | string
  url?: null | string
  newTab?: null | boolean
  appearance?: 'default' | 'outline' | null
  reference?: LinkReference | null
}

export type NavItem = { id?: string; link?: CmsLink | null }

export type HeaderDoc = { id: string; navItems?: NavItem[] | null; updatedAt?: string }
export type FooterDoc = { id: string; navItems?: NavItem[] | null; updatedAt?: string }

/** Discovery metadata for active menus emitted in `GET /api/site`. */
export type MenuSummary = {
  id: string
  slug: string
  name?: null | string
  location?: null | string
  locations?: string[] | null
  updatedAt?: null | string
}

export type MenuReferenceRelation =
  | 'pages'
  | 'posts'
  | 'products'
  | 'content-entries'
  | 'categories'
  | 'taxonomy-terms'
  | 'media'

export type MenuItemReference = {
  relationTo: MenuReferenceRelation | string
  value: string | Record<string, unknown>
}

export type MenuItemDoc = {
  id?: string
  key: string
  parentKey?: null | string
  depth?: null | number
  menuOrder?: null | number
  label?: null | string
  description?: null | string
  status?: 'published' | 'draft' | string | null
  cssClasses?: null | string | string[]
  newTab?: null | boolean
  type?: 'reference' | 'custom' | null
  reference?: MenuItemReference | null
  url?: null | string
}

export type MenuDoc = {
  id: string
  slug: string
  name?: null | string
  description?: null | string
  location?: null | string
  locations?: string[] | null
  isActive?: boolean
  items?: MenuItemDoc[] | null
  updatedAt?: string
}

export type RedirectDoc = {
  id: string
  from: string
  to?: null | {
    type?: 'reference' | 'custom' | null
    reference?: LinkReference | null
    url?: null | string
  }
}

export type CommentTargetCollection = 'posts' | 'pages' | 'products' | 'content-entries'

/**
 * Moderation-first comments and reviews (`comments` collection).
 * Staff-only fields (`authorEmail`, provenance, customer PII) are intentionally omitted.
 */
export type CommentDoc = {
  id: string
  commentType?: 'comment' | 'review' | null
  status?: 'approved' | 'pending' | 'spam' | 'trash' | string | null
  rating?: null | number
  authorName?: null | string
  body?: RichText
  submittedAt?: null | string
  createdAt?: null | string
  parent?: string | { id: string } | null
  targetCollection: CommentTargetCollection
  targetPost?: string | { id: string } | null
  targetPage?: string | { id: string } | null
  targetEntry?: string | { id: string } | null
}

export type ContentFieldSchema = {
  key: string
  label?: null | string
  fieldType:
    | 'text'
    | 'textarea'
    | 'number'
    | 'boolean'
    | 'date'
    | 'url'
    | 'select'
    | 'multiselect'
    | 'media'
    | 'gallery'
    | 'relationship'
    | 'group'
    | 'repeater'
    | 'json'
    | string
  required?: null | boolean
  searchable?: null | boolean
  optionsText?: null | string
  relationTo?: null | string
  subSchema?: ContentFieldSchema[] | null
}

export type PermalinkTemplate = '/{archive}/{slug}' | '/{archive}/{id}' | '/{slug}' | '/{id}'

export type ContentTypeDefinitionDoc = {
  id: string
  key: string
  label?: null | string
  singularLabel?: null | string
  pluralLabel?: null | string
  description?: null | string
  archiveSlug?: null | string
  hasArchive?: null | boolean
  hierarchical?: null | boolean
  permalinkTemplate?: PermalinkTemplate | null
  taxonomies?: (TaxonomyDefinitionDoc | string)[] | null
  fieldSchema?: ContentFieldSchema[] | null
  updatedAt?: string
}

export type TaxonomyDefinitionDoc = {
  id: string
  key: string
  label?: null | string
  singularLabel?: null | string
  pluralLabel?: null | string
  description?: null | string
  archiveSlug?: null | string
  hasArchive?: null | boolean
  hierarchical?: null | boolean
  updatedAt?: string
}

export type TaxonomyTermDoc = {
  id: string
  name: string
  slug: string
  description?: null | string
  taxonomy: TaxonomyDefinitionDoc | string
  parent?: TaxonomyTermDoc | string | null
  updatedAt?: string
}

export type EntryTermRelationDoc = {
  id: string
  entry: ContentEntryDoc | string
  term: TaxonomyTermDoc | string
  taxonomy?: TaxonomyDefinitionDoc | string | null
  menuOrder?: null | number
}

export type ContentRelationDoc = {
  id: string
  fromEntry: ContentEntryDoc | string
  relationKind?: null | string
  targetCollection: 'content-entries' | 'products' | 'posts' | 'pages' | 'media' | string
  targetEntry?: ContentEntryDoc | string | null
  targetPost?: PostDoc | string | null
  targetPage?: PageDoc | string | null
  targetMedia?: MediaRef
  menuOrder?: null | number
}

export type ContentEntryDoc = {
  id: string
  contentType: ContentTypeDefinitionDoc | string
  title: string
  slug: string
  status?: 'draft' | 'pending' | 'published' | 'private' | 'scheduled' | 'trash' | string | null
  publishedAt?: null | string
  excerpt?: null | string
  body?: RichText
  /** Untranslated builder output — always rendered as plain text, never raw HTML. */
  preservedHtml?: null | string
  heroImage?: MediaRef
  ogImage?: MediaRef
  gallery?: ({ image?: MediaRef } | MediaRef)[] | null
  parent?: ContentEntryDoc | string | null
  menuOrder?: null | number
  authorName?: null | string
  fieldValues?: Record<string, unknown> | null
  metaTitle?: null | string
  metaDescription?: null | string
  canonicalUrl?: null | string
  noindex?: null | boolean
  termRelations?: { docs?: EntryTermRelationDoc[] } | EntryTermRelationDoc[] | null
  outgoingRelations?: { docs?: ContentRelationDoc[] } | ContentRelationDoc[] | null
  updatedAt?: string
}

export type BrandingMedia = Media | null

export type Branding = {
  displayName: null | string
  shortName: null | string
  tagline: null | string
  primaryLogo: BrandingMedia
  compactLogo: BrandingMedia
  homeLogo: BrandingMedia
  lightLogo: BrandingMedia
  darkLogo: BrandingMedia
  favicon: BrandingMedia
  socialImage: BrandingMedia
  /** Aliases the CMS sends alongside the fields above. */
  displayNameFa: null | string
  logo: BrandingMedia
  logoCompact: BrandingMedia
  defaultOgImage: BrandingMedia
}

export type SiteDescriptor = {
  availableLocales: Locale[]
  blocks: string[]
  contractVersion: number
  defaultLocale: Locale
  domain: string
  media: { basePath: string; origin: string }
  branding: Branding | null
  menus?: { items: MenuSummary[]; locations: string[] } | null
  name: string
  slug: string
  status: SiteStatus
  store: {
    currency: 'IRT' | 'IRR' | 'USD' | 'EUR'
    paymentProvider?: null | string
    shippingEnabled?: null | boolean
  }
  shipping?: { enabled?: boolean; methods?: unknown } | null
  payments?: { currency: string; methods?: unknown } | null
  theme: {
    accent?: null | string
    background?: null | string
    foreground?: null | string
    lineHeight?: null | number
    primary?: null | string
    radius?: 'lg' | 'md' | 'none' | 'sm' | null
  } | null
  themeRuntime: null | {
    settingsVersion?: number
    theme: { key: null | string }
    package: { key: null | string }
    settings: Record<string, ThemeSettingValue>
    bindings: Record<
      string,
      null | { id: string; type: 'page' | 'post' | 'category' | 'form' | 'media'; slug: null | string; title: null | string }
    >
  }
  type: SiteType
  /** Present only when the request was resolved by a site API key. */
  id?: string
  domainVerified?: boolean
}

export type LexicalNode = { type?: string; text?: string; children?: LexicalNode[]; [key: string]: unknown }
export type RichText = null | { root?: { children?: LexicalNode[]; direction?: 'ltr' | 'rtl' | null } }

export type MetaGroup = {
  title?: null | string
  description?: null | string
  image?: MediaRef
}

export type PageDoc = {
  id: string
  title: string
  slug: string
  hero?: null | {
    type?: 'none' | 'highImpact' | 'mediumImpact' | 'lowImpact' | null
    richText?: RichText
    links?: { link?: CmsLink | null }[] | null
    media?: MediaRef
  }
  layout?: BlockRow[] | null
  meta?: null | MetaGroup
  publishedAt?: null | string
  updatedAt?: string
  _status?: 'draft' | 'published'
}

export type PostDoc = {
  id: string
  title: string
  slug: string
  heroImage?: MediaRef
  content?: RichText
  categories?: (CategoryDoc | string)[] | null
  relatedPosts?: (PostDoc | string)[] | null
  projectMetadata?: null | ProjectMetadata
  meta?: null | MetaGroup
  publishedAt?: null | string
  updatedAt?: string
  populatedAuthors?: { id?: null | string; name?: null | string }[] | null
  authors?: ({ id?: string; name?: string } | string)[] | null
  _status?: 'draft' | 'published'
}

/**
 * `posts.projectMetadata` — the only structured project facts the contract exposes.
 * Every field is optional, and the theme renders a facts table **only** for fields the
 * CMS actually returned; nothing is inferred from the narrative.
 */
export type ProjectMetadata = {
  location?: null | string
  date?: null | string
  area?: null | string
  status?: null | string
  client?: null | string
  additionalFacts?: { label?: null | string; value?: null | string }[] | null
}

export type CategoryDoc = {
  id: string
  title: string
  slug: string
  parent?: CategoryDoc | string | null
  breadcrumbs?: { doc?: string; url?: null | string; label?: null | string }[] | null
  updatedAt?: string
}

export type Paginated<T> = {
  docs: T[]
  totalDocs: number
  totalPages: number
  page: number
  limit: number
  hasNextPage: boolean
  hasPrevPage: boolean
  nextPage: null | number
  prevPage: null | number
}

export type BlockRow = { id?: string; blockType?: string; [key: string]: unknown }

export type FormFieldOption = { label: string; value: string }

export type FormField = {
  id?: string
  blockName?: null | string
  name: string
  label?: null | string
  required?: null | boolean
  width?: null | number
  defaultValue?: unknown
  fieldType?: 'checkbox' | 'country' | 'email' | 'message' | 'number' | 'select' | 'state' | 'text' | 'textarea' | null
  options?: FormFieldOption[] | null
}

export type FormDoc = {
  id: string
  title: string
  fields?: FormField[] | null
  submitButtonLabel?: null | string
  confirmationType?: 'message' | 'redirect' | null
  confirmationMessage?: RichText
  redirect?: { url?: null | string } | null
  updatedAt?: string
}

export type FindResult<T> = Paginated<T>
