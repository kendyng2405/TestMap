// app.js — MVC2 Entry Point: wires routes to controllers
import { router } from "./controllers/Router.js";
import { AuthController } from "./controllers/AuthController.js";
import { HomeController } from "./controllers/HomeController.js";
import { ProfileController } from "./controllers/ProfileController.js";
import { AdminController } from "./controllers/AdminController.js";
import { SuggestController } from "./controllers/SuggestController.js";

// Register all routes (Front Controller pattern)
router
  .register("/home",    (ctx) => HomeController.show(ctx))
  .register("/login",   (ctx) => AuthController.showLogin(ctx))
  .register("/register",(ctx) => AuthController.showRegister(ctx))
  .register("/forgot-password", (ctx) => AuthController.showForgotPassword(ctx))
  .register("/profile", router.requireAuth((ctx) => ProfileController.show(ctx)))
  .register("/suggest", router.requireAuth((ctx) => SuggestController.show(ctx)))
  .register("/admin/dashboard",          router.requireAdmin((ctx) => AdminController.dashboard(ctx)))
  .register("/admin/locations/new",      router.requireAdmin((ctx) => AdminController.showCreate(ctx)))
  .register("/admin/locations/:id/edit", router.requireAdmin((ctx) => AdminController.showEdit(ctx)))
  .register("/admin/suggestions",        router.requireAdmin((ctx) => AdminController.showSuggestions(ctx)))
  .register("/admin/users",              router.requireFounder((ctx) => AdminController.showUsers(ctx)));

// Logout handler (global)
document.addEventListener("click", (e) => {
  if (e.target.closest("#logout-btn") || e.target.closest("#mob-logout-btn")) {
    e.preventDefault();
    AuthController.logout();
  }
});

// Start router
router.init();
