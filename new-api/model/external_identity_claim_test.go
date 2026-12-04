package model

import (
	"errors"
	"os"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestExternalIdentityClaimEnforcesSingleOwnerAtomically(t *testing.T) {
	truncateTables(t)

	first := User{Username: "telegram-owner-one", Password: "password", AffCode: "telegram-owner-one"}
	second := User{Username: "telegram-owner-two", Password: "password", AffCode: "telegram-owner-two"}
	require.NoError(t, DB.Create(&first).Error)
	require.NoError(t, DB.Create(&second).Error)

	require.NoError(t, DB.Transaction(func(tx *gorm.DB) error {
		return ClaimExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, "telegram-123", first.Id)
	}))
	err := DB.Transaction(func(tx *gorm.DB) error {
		return ClaimExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, "telegram-123", second.Id)
	})
	assert.ErrorIs(t, err, ErrExternalIdentityAlreadyClaimed)

	err = DB.Transaction(func(tx *gorm.DB) error {
		return ClaimExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, "telegram-456", first.Id)
	})
	assert.ErrorIs(t, err, ErrExternalIdentityAlreadyClaimed)

	var claims []ExternalIdentityClaim
	require.NoError(t, DB.Find(&claims).Error)
	require.Len(t, claims, 1)
	assert.Equal(t, first.Id, claims[0].UserId)
	assert.Equal(t, "telegram-123", claims[0].Subject)

	require.NoError(t, DB.Transaction(func(tx *gorm.DB) error {
		return ReleaseExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, first.Id)
	}))
	require.NoError(t, DB.Transaction(func(tx *gorm.DB) error {
		return ClaimExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, "telegram-123", second.Id)
	}))
}

func TestClearTelegramBindingReleasesIdentityClaim(t *testing.T) {
	truncateTables(t)

	user := User{Username: "telegram-unbind", Password: "password", TelegramId: "telegram-unbind-id"}
	require.NoError(t, DB.Create(&user).Error)
	require.NoError(t, DB.Transaction(func(tx *gorm.DB) error {
		return ClaimExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, user.TelegramId, user.Id)
	}))

	require.NoError(t, user.ClearBinding(ExternalIdentityProviderTelegram))
	assert.Empty(t, user.TelegramId)

	var count int64
	require.NoError(t, DB.Model(&ExternalIdentityClaim{}).Where("user_id = ?", user.Id).Count(&count).Error)
	assert.Zero(t, count)
}

func TestInitializeExternalIdentityClaimsIsIdempotent(t *testing.T) {
	truncateTables(t)

	user := User{Username: "telegram-legacy", Password: "password", TelegramId: "telegram-legacy-id"}
	require.NoError(t, DB.Create(&user).Error)
	require.NoError(t, InitializeExternalIdentityClaims())
	require.NoError(t, InitializeExternalIdentityClaims())

	var claim ExternalIdentityClaim
	require.NoError(t, DB.Where("provider = ? AND subject = ?", ExternalIdentityProviderTelegram, user.TelegramId).
		First(&claim).Error)
	assert.Equal(t, user.Id, claim.UserId)
}

func TestInitializeExternalIdentityClaimsRejectsAmbiguousLegacyBindings(t *testing.T) {
	truncateTables(t)

	first := User{Username: "telegram-legacy-one", Password: "password", TelegramId: "duplicate-telegram-id", AffCode: "telegram-legacy-one"}
	second := User{Username: "telegram-legacy-two", Password: "password", TelegramId: "duplicate-telegram-id", AffCode: "telegram-legacy-two"}
	require.NoError(t, DB.Create(&first).Error)
	require.NoError(t, DB.Create(&second).Error)

	err := InitializeExternalIdentityClaims()
	assert.ErrorIs(t, err, ErrExternalIdentityAlreadyClaimed)

	var count int64
	require.NoError(t, DB.Model(&ExternalIdentityClaim{}).Count(&count).Error)
	assert.Zero(t, count)
}

func TestCreateTelegramUserRejectsNonCanonicalIdentity(t *testing.T) {
	truncateTables(t)
	for _, telegramID := range []string{"", "0", "01", "+1", "-1", " 1", "1 ", "1.0", "telegram-123", "18446744073709551616"} {
		t.Run(telegramID, func(t *testing.T) {
			user := User{Username: "tg-invalid", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
			err := DB.Transaction(func(tx *gorm.DB) error {
				return CreateTelegramUserWithTx(tx, &user, telegramID, 0)
			})
			require.Error(t, err)
			var users, claims int64
			require.NoError(t, DB.Model(&User{}).Where("username = ?", user.Username).Count(&users).Error)
			require.NoError(t, DB.Model(&ExternalIdentityClaim{}).Count(&claims).Error)
			assert.Zero(t, users)
			assert.Zero(t, claims)
		})
	}
}

// Each configured DSN must identify an isolated test database. No production
// identifiers or credentials are used; cleanup removes only this fixture's rows.
func TestTelegramRegistrationDatabaseMatrix(t *testing.T) {
	previousQuota := common.QuotaForNewUser
	common.QuotaForNewUser = 0
	t.Cleanup(func() { common.QuotaForNewUser = previousQuota })
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			var driver gorm.Dialector
			switch dialect {
			case "sqlite":
				driver = sqlite.Open(":memory:")
			case "mysql":
				dsn := os.Getenv("TEST_MYSQL_DSN")
				if dsn == "" {
					t.Skip("TEST_MYSQL_DSN is not configured")
				}
				driver = mysql.Open(dsn)
			case "postgres":
				dsn := os.Getenv("TEST_POSTGRES_DSN")
				if dsn == "" {
					t.Skip("TEST_POSTGRES_DSN is not configured")
				}
				driver = postgres.New(postgres.Config{DSN: dsn, PreferSimpleProtocol: true})
			}
			db, err := gorm.Open(driver, &gorm.Config{})
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			if dialect == "sqlite" {
				sqlDB.SetMaxOpenConns(1)
			}
			t.Cleanup(func() { require.NoError(t, sqlDB.Close()) })
			var version string
			query := "SELECT version()"
			if dialect == "sqlite" {
				query = "SELECT sqlite_version()"
			}
			require.NoError(t, db.Raw(query).Scan(&version).Error)
			t.Logf("database version: %s", version)
			require.NoError(t, db.AutoMigrate(&User{}, &ExternalIdentityClaim{}))
			t.Cleanup(func() {
				require.NoError(t, db.Where("provider = ? AND subject IN ?", ExternalIdentityProviderTelegram,
					[]string{"810000000001", "810000000002", "810000000003", "810000000004", "810000000005", "810000000006"}).Delete(&ExternalIdentityClaim{}).Error)
				require.NoError(t, db.Unscoped().Where("username IN ?", []string{
					"tg-matrix-created", "tg-matrix-rollback", "tg-matrix-deleted", "tg-matrix-blocked",
					"tg-matrix-owner", "tg-matrix-claim", "tg-matrix-racer-a", "tg-matrix-racer-b", "tg-matrix-duplicate",
				}).Delete(&User{}).Error)
			})
			t.Run("creates passwordless account and identity together", func(t *testing.T) {
				user := User{Username: "tg-matrix-created", DisplayName: "Verified TG name", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
				require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
					return CreateTelegramUserWithTx(tx, &user, "810000000001", 0)
				}))
				var stored User
				require.NoError(t, db.First(&stored, user.Id).Error)
				assert.Equal(t, "810000000001", stored.TelegramId)
				assert.Empty(t, stored.Password)
				assert.Empty(t, stored.Email)
				assert.Zero(t, stored.Quota)
				assert.Equal(t, "default", stored.Group)
				var claim ExternalIdentityClaim
				require.NoError(t, db.Where("provider = ? AND subject = ?", ExternalIdentityProviderTelegram, stored.TelegramId).First(&claim).Error)
				assert.Equal(t, stored.Id, claim.UserId)
			})
			t.Run("caller rollback removes both account and identity", func(t *testing.T) {
				user := User{Username: "tg-matrix-rollback", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
				cancel := errors.New("fixture transaction cancelled")
				err := db.Transaction(func(tx *gorm.DB) error {
					if err := CreateTelegramUserWithTx(tx, &user, "810000000002", 0); err != nil {
						return err
					}
					return cancel
				})
				require.ErrorIs(t, err, cancel)
				var count int64
				require.NoError(t, db.Unscoped().Model(&User{}).Where("username = ?", user.Username).Count(&count).Error)
				assert.Zero(t, count)
				require.NoError(t, db.Model(&ExternalIdentityClaim{}).Where("subject = ?", "810000000002").Count(&count).Error)
				assert.Zero(t, count)
			})
			t.Run("deleted legacy binding cannot create another owner", func(t *testing.T) {
				legacy := User{Username: "tg-matrix-deleted", TelegramId: "810000000003", AffCode: "tg-matrix-deleted"}
				require.NoError(t, db.Create(&legacy).Error)
				require.NoError(t, db.Delete(&legacy).Error)
				user := User{Username: "tg-matrix-blocked", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
				err := db.Transaction(func(tx *gorm.DB) error { return CreateTelegramUserWithTx(tx, &user, legacy.TelegramId, 0) })
				require.ErrorIs(t, err, ErrExternalIdentityAlreadyClaimed)
				var count int64
				require.NoError(t, db.Unscoped().Model(&User{}).Where("telegram_id = ?", legacy.TelegramId).Count(&count).Error)
				assert.EqualValues(t, 1, count)
			})
			t.Run("durable claim without legacy field still prevents signup", func(t *testing.T) {
				owner := User{Username: "tg-matrix-owner", AffCode: "tg-matrix-owner"}
				require.NoError(t, db.Create(&owner).Error)
				require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
					return ClaimExternalIdentityWithTx(tx, ExternalIdentityProviderTelegram, "810000000004", owner.Id)
				}))
				user := User{Username: "tg-matrix-claim", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
				err := db.Transaction(func(tx *gorm.DB) error { return CreateTelegramUserWithTx(tx, &user, "810000000004", 0) })
				require.ErrorIs(t, err, ErrExternalIdentityAlreadyClaimed)
				var count int64
				require.NoError(t, db.Unscoped().Model(&User{}).Where("username = ?", user.Username).Count(&count).Error)
				assert.Zero(t, count)
			})
			t.Run("concurrent registrations produce one account and one claim", func(t *testing.T) {
				start := make(chan struct{})
				results := make(chan error, 2)
				var ready sync.WaitGroup
				ready.Add(2)
				for _, name := range []string{"tg-matrix-racer-a", "tg-matrix-racer-b"} {
					go func() {
						user := User{Username: name, Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
						ready.Done()
						<-start
						results <- db.Transaction(func(tx *gorm.DB) error { return CreateTelegramUserWithTx(tx, &user, "810000000005", 0) })
					}()
				}
				ready.Wait()
				close(start)
				successes := 0
				for range 2 {
					if <-results == nil {
						successes++
					}
				}
				assert.Equal(t, 1, successes)
				var users []User
				require.NoError(t, db.Unscoped().Where("telegram_id = ?", "810000000005").Find(&users).Error)
				require.Len(t, users, 1)
				var claims []ExternalIdentityClaim
				require.NoError(t, db.Where("provider = ? AND subject = ?", ExternalIdentityProviderTelegram, "810000000005").Find(&claims).Error)
				require.Len(t, claims, 1)
				assert.Equal(t, users[0].Id, claims[0].UserId)
			})
			t.Run("username collision rolls back without claiming identity", func(t *testing.T) {
				user := User{Username: "tg-matrix-created", Role: common.RoleCommonUser, Status: common.UserStatusEnabled}
				err := db.Transaction(func(tx *gorm.DB) error { return CreateTelegramUserWithTx(tx, &user, "810000000006", 0) })
				require.Error(t, err)
				var count int64
				require.NoError(t, db.Model(&ExternalIdentityClaim{}).Where("provider = ? AND subject = ?", ExternalIdentityProviderTelegram, "810000000006").Count(&count).Error)
				assert.Zero(t, count)
			})
		})
	}
}
