using {itc.dealer.Favourites as FavouritesEntity} from '../../../db/favourites';

service FavouritesService @(requires: 'authenticated-user') {
    entity Favourites as projection on FavouritesEntity;
}
