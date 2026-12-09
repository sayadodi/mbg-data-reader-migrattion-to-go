package factories

import (
	"fmt"

	"go.laravel.com/factory"

	"app/models"
)

var Dusun = factory.New(func(fake *factory.Faker) models.Dusun {
	ket := "Dusun uji"
	return models.Dusun{
		Nama:       fmt.Sprintf("Dusun %s", fake.Unique().Word()),
		Keterangan: &ket,
	}
})
