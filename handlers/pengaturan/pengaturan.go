package pengaturan

import (
	"fmt"
	"net/http"
	"net/mail"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

type ProfileForm struct {
	Name  string `json:"name"`
	Email string `json:"email" transform:"lowercase"`
}

type OwnPasswordForm struct {
	CurrentPassword      string `json:"current_password"`
	Password             string `json:"password"`
	PasswordConfirmation string `json:"password_confirmation"`
}

type StoreUserForm struct {
	Name     string `json:"name"`
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
	Role     string `json:"role"`
	DusunID  *int64 `json:"dusun_id"`
}

type UpdateUserForm struct {
	Name    string `json:"name"`
	Email   string `json:"email" transform:"lowercase"`
	Role    string `json:"role"`
	DusunID *int64 `json:"dusun_id"`
}

type ResetPasswordForm struct {
	Password string `json:"password"`
}

func Index(r *web.Request) *web.Response {
	// STRICT STEALTH RULE (PRD 1.2): Never include role = 'developer' in users table!
	users, err := model.Query[models.User]().
		With("dusun").
		WhereNe("role", models.RoleDeveloper).
		OrderBy("role").
		OrderBy("name").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	dusuns, err := model.Query[models.Dusun]().OrderBy("nama").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	userRows := make([]map[string]any, 0, len(users))
	for _, u := range users {
		dusunNama := "-"
		if u.Dusun != nil {
			dusunNama = u.Dusun.Nama
		}
		userRows = append(userRows, map[string]any{
			"id":         u.ID,
			"name":       u.Name,
			"email":      u.Email,
			"role":       u.Role,
			"dusun_id":   u.DusunID,
			"dusun_nama": dusunNama,
		})
	}

	return inertia.Render("Pengaturan/Index", inertia.Props{
		"users":  userRows,
		"dusuns": dusuns,
	})
}

func UpdateProfil(r *web.Request) *web.Response {
	form, err := r.Bind[ProfileForm]()
	if err != nil {
		return web.Fail(err)
	}

	name := strings.TrimSpace(form.Name)
	email := strings.ToLower(strings.TrimSpace(form.Email))
	if name == "" || len([]rune(name)) > 255 {
		return web.Invalid("name", "Nama lengkap wajib diisi (maks. 255 karakter).")
	}
	if !isValidEmail(email) {
		return web.Invalid("email", "Format email tidak valid.")
	}

	me := models.CurrentUser(r)
	u, err := model.Find[models.User](r, me.ID)
	if err != nil {
		return web.Fail(err)
	}

	u.Name = name
	u.Email = email
	if err := model.Save(r, &u); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("email", "Email sudah digunakan akun lain.")
		}
		return web.Fail(err)
	}

	models.RecordActivity(r, &u, nil, nil, "profile.update", "Memperbarui profil akun sendiri")

	return web.Back().With("success", "Profil akun berhasil diperbarui.")
}

func UpdatePassword(r *web.Request) *web.Response {
	form, err := r.Bind[OwnPasswordForm]()
	if err != nil {
		return web.Fail(err)
	}

	me := models.CurrentUser(r)
	u, err := model.Find[models.User](r, me.ID)
	if err != nil {
		return web.Fail(err)
	}

	if !hash.Check(form.CurrentPassword, u.Password) {
		return web.Invalid("current_password", "Kata sandi saat ini tidak sesuai.")
	}
	if len(form.Password) < 8 || len(form.Password) > 72 {
		return web.Invalid("password", "Kata sandi baru minimal 8 karakter (maks. 72 karakter).")
	}
	if form.Password != form.PasswordConfirmation {
		return web.Invalid("password_confirmation", "Konfirmasi kata sandi tidak cocok.")
	}

	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	u.Password = hashed
	if err := model.Save(r, &u); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, &u, nil, nil, "profile.password", "Mengubah kata sandi akun sendiri")

	return web.Back().With("success", "Kata sandi Anda berhasil diubah.")
}

func StoreUser(r *web.Request) *web.Response {
	form, err := r.Bind[StoreUserForm]()
	if err != nil {
		return web.Fail(err)
	}

	name := strings.TrimSpace(form.Name)
	email := strings.ToLower(strings.TrimSpace(form.Email))
	role := strings.TrimSpace(form.Role)

	if name == "" || len([]rune(name)) > 255 {
		return web.Invalid("name", "Nama akun wajib diisi (maks. 255 karakter).")
	}
	if !isValidEmail(email) {
		return web.Invalid("email", "Format email tidak valid.")
	}
	if len(form.Password) < 8 || len(form.Password) > 72 {
		return web.Invalid("password", "Kata sandi minimal 8 karakter (maks. 72 karakter).")
	}
	if role != models.RoleSuperAdmin && role != models.RolePetugasDusun {
		return web.Invalid("role", "Peran akun harus super_admin atau petugas_dusun.")
	}

	var dusunID *int64
	if role == models.RolePetugasDusun {
		if form.DusunID == nil || *form.DusunID <= 0 {
			return web.Invalid("dusun_id", "Petugas dusun wajib terikat pada 1 wilayah dusun.")
		}
		id := *form.DusunID
		exists, err := model.Query[models.Dusun]().WhereEq("id", id).Exists(r)
		if err != nil {
			return web.Fail(err)
		}
		if !exists {
			return web.Invalid("dusun_id", "Wilayah dusun tidak ditemukan.")
		}
		dusunID = &id
	}

	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}

	u := models.User{
		Name:     name,
		Email:    email,
		Password: hashed,
		Role:     role,
		DusunID:  dusunID,
	}
	if err := model.Create(r, &u); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("email", "Email sudah terdaftar.")
		}
		return web.Fail(err)
	}

	models.RecordActivity(r, models.CurrentUser(r), dusunID, nil, "users.create", fmt.Sprintf("Membuat akun %s (%s)", u.Role, u.Name))

	return web.Back().With("success", "Akun pengguna baru berhasil dibuat.")
}

func UpdateUser(r *web.Request) *web.Response {
	target, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	// STRICT STEALTH RULE (PRD 1.2): Hide developer accounts with 404!
	if target.IsDeveloper() {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Bind[UpdateUserForm]()
	if err != nil {
		return web.Fail(err)
	}

	name := strings.TrimSpace(form.Name)
	email := strings.ToLower(strings.TrimSpace(form.Email))
	role := strings.TrimSpace(form.Role)

	if name == "" || len([]rune(name)) > 255 {
		return web.Invalid("name", "Nama akun wajib diisi (maks. 255 karakter).")
	}
	if !isValidEmail(email) {
		return web.Invalid("email", "Format email tidak valid.")
	}
	if role != models.RoleSuperAdmin && role != models.RolePetugasDusun {
		return web.Invalid("role", "Peran akun harus super_admin atau petugas_dusun.")
	}
	me := models.CurrentUser(r)
	if me != nil && target.ID == me.ID && role != target.Role {
		return web.Invalid("role", "Anda tidak dapat mengubah peran akun Anda sendiri.")
	}

	var dusunID *int64
	if role == models.RolePetugasDusun {
		if form.DusunID == nil || *form.DusunID <= 0 {
			return web.Invalid("dusun_id", "Petugas dusun wajib memilih dusun.")
		}
		id := *form.DusunID
		exists, err := model.Query[models.Dusun]().WhereEq("id", id).Exists(r)
		if err != nil {
			return web.Fail(err)
		}
		if !exists {
			return web.Invalid("dusun_id", "Wilayah dusun tidak ditemukan.")
		}
		dusunID = &id
	}

	target.Name = name
	target.Email = email
	target.Role = role
	target.DusunID = dusunID

	if err := model.Save(r, &target); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("email", "Email sudah digunakan akun lain.")
		}
		return web.Fail(err)
	}

	models.RecordActivity(r, models.CurrentUser(r), dusunID, nil, "users.update", fmt.Sprintf("Memperbarui akun #%d (%s)", target.ID, target.Role))

	return web.Back().With("success", "Data akun berhasil diperbarui.")
}

func ResetUserPassword(r *web.Request) *web.Response {
	target, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	if target.IsDeveloper() {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Bind[ResetPasswordForm]()
	if err != nil {
		return web.Fail(err)
	}
	if len(form.Password) < 8 || len(form.Password) > 72 {
		return web.Invalid("password", "Kata sandi baru minimal 8 karakter (maks. 72 karakter).")
	}

	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	target.Password = hashed
	if err := model.Save(r, &target); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, models.CurrentUser(r), target.DusunID, nil, "users.reset_password", fmt.Sprintf("Reset kata sandi akun #%d", target.ID))

	return web.Back().With("success", fmt.Sprintf("Kata sandi untuk %s berhasil direset.", target.Name))
}

func DestroyUser(r *web.Request) *web.Response {
	target, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	if target.IsDeveloper() {
		return web.Abort(http.StatusNotFound)
	}

	me := models.CurrentUser(r)
	if me != nil && target.ID == me.ID {
		return web.Back().With("error", "Anda tidak dapat menghapus akun Anda sendiri.")
	}

	if err := model.Delete(r, &target); err != nil {
		return web.Fail(err)
	}

	models.RecordActivity(r, me, target.DusunID, nil, "users.delete", fmt.Sprintf("Menghapus akun #%d (%s)", target.ID, target.Role))

	return web.Back().With("success", "Akun pengguna berhasil dihapus.")
}

func isValidEmail(raw string) bool {
	if raw == "" || len(raw) > 255 || strings.ContainsAny(raw, " \t\r\n") {
		return false
	}
	addr, err := mail.ParseAddress(raw)
	if err != nil || addr.Address != raw {
		return false
	}
	at := strings.LastIndex(raw, "@")
	if at <= 0 || at >= len(raw)-1 {
		return false
	}
	domain := raw[at+1:]
	return strings.Contains(domain, ".") && !strings.HasPrefix(domain, ".") && !strings.HasSuffix(domain, ".")
}
