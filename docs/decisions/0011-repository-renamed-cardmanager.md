# 0011: Repository renamed Vagharlix/CardManager

Status: accepted (3 Dec 2026); the display name part is replaced by [0025](0025-app-named-cardmanager.md)

## Decision

Links, the update check, the User-Agent and the app's header use *CardManager*.

## Options rejected

- **Renaming the app identifiers.** `com.card-manager.app`, `com.card_manager.app`, the executable name and `productName` stay: changing them would install a second app instead of updating, and move the data folder.

## Consequences

- The name under the icon and in the packages is still `card-manager` until the owner decides otherwise.
