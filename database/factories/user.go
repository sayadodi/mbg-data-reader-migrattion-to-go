package factories

import (
	"go.laravel.com/factory"

	"app/models"
)

var User = factory.New(func(fake *factory.Faker) models.User {
	return models.User{
		Name:            fake.Name(),
		Email:           fake.Unique().Email(),
		EmailVerifiedAt: new(fake.Now()),
		Password:        fake.Password(),
		Role:            models.RoleSuperAdmin,
	}
})

func SuperAdmin(_ *factory.Faker, user *models.User) {
	user.Role = models.RoleSuperAdmin
	user.DusunID = nil
}

func PetugasDusun(dusunID int64) func(*factory.Faker, *models.User) {
	return func(_ *factory.Faker, user *models.User) {
		id := dusunID
		user.Role = models.RolePetugasDusun
		user.DusunID = &id
	}
}

func Developer(_ *factory.Faker, user *models.User) {
	user.Role = models.RoleDeveloper
	user.DusunID = nil
}
