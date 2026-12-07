using { customer as ext } from '../../external/customer';

service CustomerService {

    entity Customers as projection on ext.CustomerSet;

    entity Plants as projection on ext.PlantSet;

}