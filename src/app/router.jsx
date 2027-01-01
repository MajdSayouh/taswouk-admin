// View layer: defines all top-level routes for the admin dashboard UI
import { lazy, Suspense } from 'react'
import { Route, Navigate, Outlet } from 'react-router-dom'
import { DashboardLayout } from '../layouts/DashboardLayout'
import { LoginPage } from '../views/auth/LoginPage'
import { RequireAuth } from './RequireAuth.jsx'
import { RequireAdmin } from '../components/auth/RequireAdmin.jsx'
import { GuestOnly } from './GuestOnly.jsx'
import { LegacyMallRoute } from './LegacyMallRoute.jsx'
import { PageLoader } from '../components/ui/PageLoader.jsx'

const DashboardPage = lazy(() =>
  import('../views/dashboard/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage })),
)
const ProductsListPage = lazy(() =>
  import('../views/products/ProductsListPage.jsx').then((m) => ({ default: m.ProductsListPage })),
)
const ProductCreatePage = lazy(() =>
  import('../views/products/ProductCreatePage.jsx').then((m) => ({ default: m.ProductCreatePage })),
)
const ProductEditPage = lazy(() =>
  import('../views/products/ProductEditPage.jsx').then((m) => ({ default: m.ProductEditPage })),
)
const ProductDetailPage = lazy(() =>
  import('../views/products/ProductDetailPage.jsx').then((m) => ({ default: m.ProductDetailPage })),
)
const ProductVariantAuditPage = lazy(() =>
  import('../views/products/ProductVariantAuditPage.jsx').then((m) => ({
    default: m.ProductVariantAuditPage,
  })),
)
const ProductDuplicateVariantsPage = lazy(() =>
  import('../views/products/ProductDuplicateVariantsPage.jsx').then((m) => ({
    default: m.ProductDuplicateVariantsPage,
  })),
)
const OrdersListPage = lazy(() =>
  import('../views/orders/OrdersListPage.jsx').then((m) => ({ default: m.OrdersListPage })),
)
const DriversListPage = lazy(() =>
  import('../views/drivers/DriversListPage.jsx').then((m) => ({ default: m.DriversListPage })),
)
const DriverDetailPage = lazy(() =>
  import('../views/drivers/DriverDetailPage.jsx').then((m) => ({ default: m.DriverDetailPage })),
)
const LiveDriversMapPage = lazy(() =>
  import('../views/drivers/LiveDriversMapPage.jsx').then((m) => ({ default: m.LiveDriversMapPage })),
)
const CategoriesListPage = lazy(() =>
  import('../views/categories/CategoriesListPage.jsx').then((m) => ({
    default: m.CategoriesListPage,
  })),
)
const StoresListPage = lazy(() =>
  import('../views/stores/StoresListPage.jsx').then((m) => ({ default: m.StoresListPage })),
)
const CouponsListPage = lazy(() =>
  import('../views/coupons/CouponsListPage.jsx').then((m) => ({ default: m.CouponsListPage })),
)
const CouponCreatePage = lazy(() =>
  import('../views/coupons/CouponCreatePage.jsx').then((m) => ({ default: m.CouponCreatePage })),
)
const CouponEditPage = lazy(() =>
  import('../views/coupons/CouponEditPage.jsx').then((m) => ({ default: m.CouponEditPage })),
)
const ProgressiveCouponsListPage = lazy(() =>
  import('../views/progressiveCoupons/ProgressiveCouponsListPage.jsx').then((m) => ({
    default: m.ProgressiveCouponsListPage,
  })),
)
const ProgressiveCouponCreatePage = lazy(() =>
  import('../views/progressiveCoupons/ProgressiveCouponCreatePage.jsx').then((m) => ({
    default: m.ProgressiveCouponCreatePage,
  })),
)
const StoreCreatePage = lazy(() =>
  import('../views/stores/StoreCreatePage.jsx').then((m) => ({ default: m.StoreCreatePage })),
)
const StoreEditPage = lazy(() =>
  import('../views/stores/StoreEditPage.jsx').then((m) => ({ default: m.StoreEditPage })),
)
const StoreOrdersPage = lazy(() =>
  import('../views/stores/StoreOrdersPage.jsx').then((m) => ({ default: m.StoreOrdersPage })),
)
const SellersListPage = lazy(() =>
  import('../views/sellers/SellersListPage.jsx').then((m) => ({ default: m.SellersListPage })),
)
const SellerCreatePage = lazy(() =>
  import('../views/sellers/SellerCreatePage.jsx').then((m) => ({ default: m.SellerCreatePage })),
)
const SellerDetailPage = lazy(() =>
  import('../views/sellers/SellerDetailPage.jsx').then((m) => ({ default: m.SellerDetailPage })),
)
const SellerEditPage = lazy(() =>
  import('../views/sellers/SellerEditPage.jsx').then((m) => ({ default: m.SellerEditPage })),
)
const MallAdminListPage = lazy(() =>
  import('../views/malls/MallAdminListPage.jsx').then((m) => ({
    default: m.MallAdminListPage,
  })),
)
const MallCreatePage = lazy(() =>
  import('../views/malls/MallCreatePage.jsx').then((m) => ({ default: m.MallCreatePage })),
)
const MallEditPage = lazy(() =>
  import('../views/malls/MallEditPage.jsx').then((m) => ({ default: m.MallEditPage })),
)
const ModerationQueuePage = lazy(() =>
  import('../views/moderation/ModerationQueuePage.jsx').then((m) => ({
    default: m.ModerationQueuePage,
  })),
)
const ProductRequestsPage = lazy(() =>
  import('../views/product-requests/ProductRequestsPage.jsx').then((m) => ({
    default: m.ProductRequestsPage,
  })),
)
const ModerationReviewPage = lazy(() =>
  import('../views/moderation/ModerationReviewPage.jsx').then((m) => ({
    default: m.ModerationReviewPage,
  })),
)
const ExternalShopsListPage = lazy(() =>
  import('../views/external-shops/ExternalShopsListPage.jsx').then((m) => ({
    default: m.ExternalShopsListPage,
  })),
)
const ExternalShopCreatePage = lazy(() =>
  import('../views/external-shops/ExternalShopCreatePage.jsx').then((m) => ({
    default: m.ExternalShopCreatePage,
  })),
)
const ExternalShopEditPage = lazy(() =>
  import('../views/external-shops/ExternalShopEditPage.jsx').then((m) => ({
    default: m.ExternalShopEditPage,
  })),
)
const MallCategoriesListPage = lazy(() =>
  import('../views/mall-categories/MallCategoriesListPage.jsx').then((m) => ({
    default: m.MallCategoriesListPage,
  })),
)
const AdminProfilePage = lazy(() =>
  import('../views/profile/AdminProfilePage.jsx').then((m) => ({ default: m.AdminProfilePage })),
)
const BannersListPage = lazy(() =>
  import('../views/banners/BannersListPage.jsx').then((m) => ({ default: m.BannersListPage })),
)
const PointsSettingsPage = lazy(() =>
  import('../views/points/PointsSettingsPage.jsx').then((m) => ({ default: m.PointsSettingsPage })),
)
const ReferralsPage = lazy(() =>
  import('../views/referrals/ReferralsPage.jsx').then((m) => ({ default: m.ReferralsPage })),
)
const MerchantsPage = lazy(() =>
  import('../views/merchants/MerchantsPage.jsx').then((m) => ({ default: m.MerchantsPage })),
)
const ContactChannelsPage = lazy(() =>
  import('../views/contact-channels/ContactChannelsPage.jsx').then((m) => ({ default: m.ContactChannelsPage })),
)
const ExchangeRateSettingsPage = lazy(() =>
  import('../views/exchange-rate/ExchangeRateSettingsPage.jsx').then((m) => ({
    default: m.ExchangeRateSettingsPage,
  })),
)
const FinancePage = lazy(() =>
  import('../views/finance/FinancePage.jsx').then((m) => ({
    default: m.FinancePage,
  })),
)
const OrderChangesPage = lazy(() =>
  import('../views/order-changes/OrderChangesPage.jsx').then((m) => ({ default: m.OrderChangesPage })),
)
const DeliveryRunsPage = lazy(() =>
  import('../views/delivery-runs/DeliveryRunsPage.jsx').then((m) => ({ default: m.DeliveryRunsPage })),
)
const ExternalInvoicesPage = lazy(() =>
  import('../views/external-invoices/ExternalInvoicesPage.jsx').then((m) => ({
    default: m.ExternalInvoicesPage,
  })),
)
const UsersByRolePage = lazy(() =>
  import('../views/users/UsersByRolePage.jsx').then((m) => ({ default: m.UsersByRolePage })),
)
const ActiveCustomersPage = lazy(() =>
  import('../views/users/ActiveCustomersPage.jsx').then((m) => ({ default: m.ActiveCustomersPage })),
)
const SignupCodesPage = lazy(() =>
  import('../views/users/SignupCodesPage.jsx').then((m) => ({ default: m.SignupCodesPage })),
)
const UsageReportPage = lazy(() =>
  import('../views/users/UsageReportPage.jsx').then((m) => ({ default: m.UsageReportPage })),
)
const CustomerDetailPage = lazy(() =>
  import('../views/users/CustomerDetailPage.jsx').then((m) => ({ default: m.CustomerDetailPage })),
)
const CustomerWalletPage = lazy(() =>
  import('../views/users/CustomerWalletPage.jsx').then((m) => ({ default: m.CustomerWalletPage })),
)
const NotificationsIndexPage = lazy(() =>
  import('../views/notifications/NotificationsIndexPage.jsx').then((m) => ({
    default: m.NotificationsIndexPage,
  })),
)
const NotificationBroadcastPage = lazy(() =>
  import('../views/notifications/NotificationBroadcastPage.jsx').then((m) => ({
    default: m.NotificationBroadcastPage,
  })),
)
const NotificationSendPage = lazy(() =>
  import('../views/notifications/NotificationSendPage.jsx').then((m) => ({
    default: m.NotificationSendPage,
  })),
)

function LazyPage({ children }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>
}

/**
 * Every route of the dashboard as <Route> elements, for createRoutesFromElements in dataRouter.js
 * (it is called there, not rendered). Same routes and order as the <Routes> it replaces.
 */
export function AppRoutes() {
  return (
    <>
      <Route path="/" element={<Navigate to="/home" replace />} />

      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route path="/" element={<DashboardLayout />}>
          <Route index element={<Navigate to="home" replace />} />
          <Route
            path="home"
            element={
              <LazyPage>
                <DashboardPage />
              </LazyPage>
            }
          />
          <Route
            path="products"
            element={
              <LazyPage>
                <ProductsListPage />
              </LazyPage>
            }
          />
          <Route
            path="products/create"
            element={
              <LazyPage>
                <ProductCreatePage />
              </LazyPage>
            }
          />
          <Route
            path="products/:id/edit"
            element={
              <LazyPage>
                <ProductEditPage />
              </LazyPage>
            }
          />
          <Route
            path="products/:id"
            element={
              <LazyPage>
                <ProductDetailPage />
              </LazyPage>
            }
          />
          <Route
            path="orders"
            element={
              <LazyPage>
                <OrdersListPage />
              </LazyPage>
            }
          />
          <Route
            path="categories"
            element={
              <LazyPage>
                <CategoriesListPage />
              </LazyPage>
            }
          />
          <Route
            path="stores"
            element={
              <LazyPage>
                <StoresListPage />
              </LazyPage>
            }
          />
          <Route
            path="stores/create"
            element={
              <LazyPage>
                <StoreCreatePage />
              </LazyPage>
            }
          />
          <Route
            path="stores/:id/edit"
            element={
              <LazyPage>
                <StoreEditPage />
              </LazyPage>
            }
          />
          <Route element={<RequireAdmin />}>
            {/* «سجل الطلبات» of one store (owner, 2026-12-27). */}
            <Route
              path="stores/:id/orders"
              element={
                <LazyPage>
                  <StoreOrdersPage />
                </LazyPage>
              }
            />
            <Route
              path="drivers"
              element={
                <LazyPage>
                  <DriversListPage />
                </LazyPage>
              }
            />
            <Route
              path="coupons"
              element={
                <LazyPage>
                  <CouponsListPage />
                </LazyPage>
              }
            />
            <Route
              path="coupons/create"
              element={
                <LazyPage>
                  <CouponCreatePage />
                </LazyPage>
              }
            />
            <Route
              path="coupons/:id/edit"
              element={
                <LazyPage>
                  <CouponEditPage />
                </LazyPage>
              }
            />
            <Route
              path="drivers/live"
              element={
                <LazyPage>
                  <LiveDriversMapPage />
                </LazyPage>
              }
            />
            <Route
              path="drivers/:id"
              element={
                <LazyPage>
                  <DriverDetailPage />
                </LazyPage>
              }
            />
            <Route
              path="products/variant-audit"
              element={
                <LazyPage>
                  <ProductVariantAuditPage />
                </LazyPage>
              }
            />
            <Route
              path="products/duplicate-variants"
              element={
                <LazyPage>
                  <ProductDuplicateVariantsPage />
                </LazyPage>
              }
            />
            <Route path="restaurants" element={<Outlet />}>
              <Route
                index
                element={
                  <LazyPage>
                    <StoresListPage section="restaurant" />
                  </LazyPage>
                }
              />
              <Route
                path="create"
                element={
                  <LazyPage>
                    <StoreCreatePage section="restaurant" />
                  </LazyPage>
                }
              />
              <Route
                path=":id/edit"
                element={
                  <LazyPage>
                    <StoreEditPage section="restaurant" />
                  </LazyPage>
                }
              />
            </Route>
            <Route path="pharmacies" element={<Outlet />}>
              <Route
                index
                element={
                  <LazyPage>
                    <StoresListPage section="pharmacy" />
                  </LazyPage>
                }
              />
              <Route
                path="create"
                element={
                  <LazyPage>
                    <StoreCreatePage section="pharmacy" />
                  </LazyPage>
                }
              />
              <Route
                path=":id/edit"
                element={
                  <LazyPage>
                    <StoreEditPage section="pharmacy" />
                  </LazyPage>
                }
              />
            </Route>
            <Route
              path="progressive-coupons"
              element={
                <LazyPage>
                  <ProgressiveCouponsListPage />
                </LazyPage>
              }
            />
            <Route
              path="progressive-coupons/create"
              element={
                <LazyPage>
                  <ProgressiveCouponCreatePage />
                </LazyPage>
              }
            />
            <Route
              path="banners"
              element={
                <LazyPage>
                  <BannersListPage />
                </LazyPage>
              }
            />
            <Route
              path="points"
              element={
                <LazyPage>
                  <PointsSettingsPage />
                </LazyPage>
              }
            />
            <Route
              path="referrals"
              element={
                <LazyPage>
                  <ReferralsPage />
                </LazyPage>
              }
            />
            <Route
              path="merchants"
              element={
                <LazyPage>
                  <MerchantsPage />
                </LazyPage>
              }
            />
            <Route
              path="contact-channels"
              element={
                <LazyPage>
                  <ContactChannelsPage />
                </LazyPage>
              }
            />
            <Route
              path="exchange-rate"
              element={
                <LazyPage>
                  <ExchangeRateSettingsPage />
                </LazyPage>
              }
            />
            <Route
              path="finance"
              element={
                <LazyPage>
                  <FinancePage />
                </LazyPage>
              }
            />
            <Route
              path="order-changes"
              element={
                <LazyPage>
                  <OrderChangesPage />
                </LazyPage>
              }
            />
            <Route
              path="delivery-runs"
              element={
                <LazyPage>
                  <DeliveryRunsPage />
                </LazyPage>
              }
            />
            <Route
              path="external-invoices"
              element={
                <LazyPage>
                  <ExternalInvoicesPage />
                </LazyPage>
              }
            />
            <Route path="users" element={<Outlet />}>
              <Route index element={<Navigate to="customers" replace />} />
              <Route
                path="customers"
                element={
                  <LazyPage>
                    <UsersByRolePage role="CUSTOMER" />
                  </LazyPage>
                }
              />
              <Route
                path="active-customers"
                element={
                  <LazyPage>
                    <ActiveCustomersPage />
                  </LazyPage>
                }
              />
              <Route
                path="signup-codes"
                element={
                  <LazyPage>
                    <SignupCodesPage />
                  </LazyPage>
                }
              />
              <Route
                path="behavior"
                element={
                  <LazyPage>
                    <UsageReportPage />
                  </LazyPage>
                }
              />
              <Route
                path="customers/:id"
                element={
                  <LazyPage>
                    <CustomerDetailPage />
                  </LazyPage>
                }
              />
              <Route
                path="customers/:id/wallet"
                element={
                  <LazyPage>
                    <CustomerWalletPage />
                  </LazyPage>
                }
              />
              <Route
                path="sellers"
                element={
                  <LazyPage>
                    <UsersByRolePage role="SELLER" />
                  </LazyPage>
                }
              />
              <Route
                path="delivery"
                element={
                  <LazyPage>
                    <UsersByRolePage role="DELIVERY" />
                  </LazyPage>
                }
              />
              <Route
                path="admins"
                element={
                  <LazyPage>
                    <UsersByRolePage role="ADMIN" />
                  </LazyPage>
                }
              />
            </Route>
            <Route path="notifications" element={<Outlet />}>
              <Route
                index
                element={
                  <LazyPage>
                    <NotificationsIndexPage />
                  </LazyPage>
                }
              />
              <Route
                path="broadcast"
                element={
                  <LazyPage>
                    <NotificationBroadcastPage />
                  </LazyPage>
                }
              />
              <Route
                path="send"
                element={
                  <LazyPage>
                    <NotificationSendPage />
                  </LazyPage>
                }
              />
            </Route>
            <Route path="sellers" element={<Outlet />}>
              <Route
                index
                element={
                  <LazyPage>
                    <SellersListPage />
                  </LazyPage>
                }
              />
              <Route
                path="create"
                element={
                  <LazyPage>
                    <SellerCreatePage />
                  </LazyPage>
                }
              />
              <Route
                path=":id"
                element={
                  <LazyPage>
                    <SellerDetailPage />
                  </LazyPage>
                }
              />
              <Route
                path=":id/edit"
                element={
                  <LazyPage>
                    <SellerEditPage />
                  </LazyPage>
                }
              />
            </Route>
            <Route element={<LegacyMallRoute />}>
              <Route path="malls" element={<Outlet />}>
                <Route
                  index
                  element={
                    <LazyPage>
                      <MallAdminListPage />
                    </LazyPage>
                  }
                />
                <Route
                  path="create"
                  element={
                    <LazyPage>
                      <MallCreatePage />
                    </LazyPage>
                  }
                />
                <Route
                  path=":id/edit"
                  element={
                    <LazyPage>
                      <MallEditPage />
                    </LazyPage>
                  }
                />
              </Route>
              <Route
                path="mall-categories"
                element={
                  <LazyPage>
                    <MallCategoriesListPage />
                  </LazyPage>
                }
              />
            </Route>
            <Route path="external-shops" element={<Outlet />}>
              <Route
                index
                element={
                  <LazyPage>
                    <ExternalShopsListPage />
                  </LazyPage>
                }
              />
              <Route
                path="create"
                element={
                  <LazyPage>
                    <ExternalShopCreatePage />
                  </LazyPage>
                }
              />
              <Route
                path=":id/edit"
                element={
                  <LazyPage>
                    <ExternalShopEditPage />
                  </LazyPage>
                }
              />
            </Route>
            <Route
              path="product-requests"
              element={
                <LazyPage>
                  <ProductRequestsPage />
                </LazyPage>
              }
            />
            <Route path="moderation" element={<Outlet />}>
              <Route
                index
                element={
                  <LazyPage>
                    <ModerationQueuePage />
                  </LazyPage>
                }
              />
              <Route
                path=":id"
                element={
                  <LazyPage>
                    <ModerationReviewPage />
                  </LazyPage>
                }
              />
            </Route>
          </Route>
          <Route
            path="profile"
            element={
              <LazyPage>
                <AdminProfilePage />
              </LazyPage>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/home" replace />} />
    </>
  )
}
