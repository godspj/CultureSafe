;; cultural-asset-nft.clar
;; Cultural Asset NFT Contract for CultureSafe
;; Implements SIP-009 NFT standard with enhancements for cultural preservation
;; Features: Minting with IPFS-linked metadata, transfer restrictions (soulbound option), admin controls, pausing, burning
;; Ensures cultural assets are preserved immutably, with community-driven restrictions
;; Clarity version: Latest (Stacks 2.1+ compatible)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INSUFFICIENT-PERMISSIONS u101)
(define-constant ERR-NO-TOKEN u102)
(define-constant ERR-ALREADY-OWNS u103)
(define-constant ERR-PAUSED u104)
(define-constant ERR-ZERO-ADDRESS u105)
(define-constant ERR-TOKEN-LOCKED u106)
(define-constant ERR-MAX-MINT-REACHED u107)
(define-constant ERR-INVALID-METADATA u108)
(define-constant ERR-NOT-OWNER u109)
(define-constant ERR-BURN-DISABLED u110)

;; NFT metadata constants
(define-constant CONTRACT-NAME "Cultural Asset NFT")
(define-constant MAX-MINT-LIMIT u10000) ;; Arbitrary max NFTs for the platform

;; Contract state variables
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var last-token-id uint u0)
(define-data-var mint-enabled bool true)
(define-data-var burn-enabled bool false) ;; Burning disabled by default for preservation

;; Maps for NFT data
(define-map token-owners uint principal) ;; token-id -> owner
(define-map token-uris uint (string-ascii 256)) ;; token-id -> IPFS CID or URI
(define-map token-locked uint bool) ;; token-id -> locked (soulbound/non-transferable)
(define-map approved-minters principal bool) ;; principals allowed to mint

;; Define the NFT trait (SIP-009)
(define-trait nft-trait
  (
    ;; Get the last minted token ID
    (get-last-token-id () (response uint uint))

    ;; Get the token URI (metadata link, e.g., IPFS)
    (get-token-uri (uint) (response (optional (string-ascii 256)) uint))

    ;; Get the owner of a token
    (get-owner (uint) (response (optional principal) uint))

    ;; Transfer a token
    (transfer (uint principal principal) (response bool uint))
  )
)

;; Private helper: Check if caller is admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: Check if caller is admin or approved minter
(define-private (can-mint)
  (or (is-admin) (default-to false (map-get? approved-minters tx-sender)))
)

;; Private helper: Ensure contract is not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: Validate URI (simple check for non-empty)
(define-private (validate-uri (uri (string-ascii 256)))
  (asserts! (> (len uri) u0) (err ERR-INVALID-METADATA))
)

;; Admin: Transfer admin rights
(define-public (transfer-admin (new-admin principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-admin 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS)) ;; Avoid burn address
    (var-set admin new-admin)
    (ok true)
  )
)

;; Admin: Pause/unpause contract
(define-public (set-paused (pause bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set paused pause)
    (ok pause)
  )
)

;; Admin: Enable/disable minting
(define-public (set-mint-enabled (enabled bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set mint-enabled enabled)
    (ok enabled)
  )
)

;; Admin: Enable/disable burning
(define-public (set-burn-enabled (enabled bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set burn-enabled enabled)
    (ok enabled)
  )
)

;; Admin: Add/remove approved minter
(define-public (set-approved-minter (minter principal) (approved bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq minter 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (map-set approved-minters minter approved)
    (ok approved)
  )
)

;; Mint a new NFT
(define-public (mint (recipient principal) (uri (string-ascii 256)) (locked bool))
  (begin
    (ensure-not-paused)
    (asserts! (var-get mint-enabled) (err ERR-NOT-AUTHORIZED))
    (asserts! (can-mint) (err ERR-INSUFFICIENT-PERMISSIONS))
    (asserts! (not (is-eq recipient 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (validate-uri uri)
    (let ((new-id (+ (var-get last-token-id) u1)))
      (asserts! (<= new-id MAX-MINT-LIMIT) (err ERR-MAX-MINT-REACHED))
      (map-set token-owners new-id recipient)
      (map-set token-uris new-id uri)
      (map-set token-locked new-id locked)
      (var-set last-token-id new-id)
      (print { event: "mint", token-id: new-id, recipient: recipient, uri: uri, locked: locked }) ;; Emit event
      (ok new-id)
    )
  )
)

;; Burn an NFT (if enabled)
(define-public (burn (token-id uint))
  (begin
    (ensure-not-paused)
    (asserts! (var-get burn-enabled) (err ERR-BURN-DISABLED))
    (let ((owner (unwrap! (map-get? token-owners token-id) (err ERR-NO-TOKEN))))
      (asserts! (is-eq tx-sender owner) (err ERR-NOT-OWNER))
      (map-delete token-owners token-id)
      (map-delete token-uris token-id)
      (map-delete token-locked token-id)
      (print { event: "burn", token-id: token-id }) ;; Emit event
      (ok true)
    )
  )
)

;; Transfer NFT (SIP-009)
(define-public (transfer (token-id uint) (sender principal) (recipient principal))
  (begin
    (ensure-not-paused)
    (asserts! (is-eq tx-sender sender) (err ERR-NOT-AUTHORIZED)) ;; Sender must call
    (asserts! (not (is-eq recipient 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (let ((owner (unwrap! (map-get? token-owners token-id) (err ERR-NO-TOKEN)))
          (locked (default-to false (map-get? token-locked token-id))))
      (asserts! (is-eq owner sender) (err ERR-NOT-OWNER))
      (asserts! (not locked) (err ERR-TOKEN-LOCKED))
      (map-set token-owners token-id recipient)
      (print { event: "transfer", token-id: token-id, from: sender, to: recipient }) ;; Emit event
      (ok true)
    )
  )
)

;; Update token URI (admin only, for corrections)
(define-public (update-uri (token-id uint) (new-uri (string-ascii 256)))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-some (map-get? token-owners token-id)) (err ERR-NO-TOKEN))
    (validate-uri new-uri)
    (map-set token-uris token-id new-uri)
    (print { event: "update-uri", token-id: token-id, new-uri: new-uri }) ;; Emit event
    (ok true)
  )
)

;; Toggle lock on token (admin or owner)
(define-public (toggle-lock (token-id uint) (lock bool))
  (begin
    (ensure-not-paused)
    (let ((owner (unwrap! (map-get? token-owners token-id) (err ERR-NO-TOKEN))))
      (asserts! (or (is-admin) (is-eq tx-sender owner)) (err ERR-NOT-AUTHORIZED))
      (map-set token-locked token-id lock)
      (print { event: "toggle-lock", token-id: token-id, locked: lock }) ;; Emit event
      (ok true)
    )
  )
)

;; Read-only: Get last token ID (SIP-009)
(define-read-only (get-last-token-id)
  (ok (var-get last-token-id))
)

;; Read-only: Get token URI (SIP-009)
(define-read-only (get-token-uri (token-id uint))
  (ok (map-get? token-uris token-id))
)

;; Read-only: Get owner (SIP-009)
(define-read-only (get-owner (token-id uint))
  (ok (map-get? token-owners token-id))
)

;; Read-only: Get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: Is paused
(define-read-only (is-paused)
  (ok (var-get paused))
)

;; Read-only: Is mint enabled
(define-read-only (get-mint-enabled)
  (ok (var-get mint-enabled))
)

;; Read-only: Is burn enabled
(define-read-only (get-burn-enabled)
  (ok (var-get burn-enabled))
)

;; Read-only: Is token locked
(define-read-only (is-token-locked (token-id uint))
  (ok (default-to false (map-get? token-locked token-id)))
)

;; Read-only: Check if principal is approved minter
(define-read-only (is-approved-minter (minter principal))
  (ok (default-to false (map-get? approved-minters minter)))
)

;; Additional utility: Get full token metadata (for frontend)
(define-read-only (get-token-metadata (token-id uint))
  (match (map-get? token-owners token-id)
    owner (ok {
      owner: owner,
      uri: (map-get? token-uris token-id),
      locked: (default-to false (map-get? token-locked token-id))
    })
    (err ERR-NO-TOKEN)
  )
)

